import { Router, type Request, type Response } from 'express';
import { eq } from 'drizzle-orm';
import {
  isDatabaseUnavailableError,
  logDatabaseUnavailableOnce,
  withRlsContext,
} from '../../db/index.ts';
import { planConfigs, paymentTransactions, users } from '../../db/schema.ts';
import { createRateLimiter } from '../middleware/rateLimiter.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';
import {
  DEFAULT_PLAN_SEEDS,
  getDecryptedIntegrationTokens,
  getPublicPaymentMethods,
} from '../services/admin/platformCatalogService.ts';
import { getEffectiveDomainConfig } from '../services/deployment/domainManagementService.ts';
import { sendPaymentReceiptEmail } from '../services/emailService.ts';
import {
  PALMPESA_MAX_TZS_AMOUNT,
  PALMPESA_MIN_TZS_AMOUNT,
  applyPalmPesaStateUpdate,
  classifyPalmPesaStatus,
  fetchPalmPesaPaymentStatus,
  formatPalmPesaFailureReason,
  initiatePalmPesaPayment,
  normalizePalmPesaPhone,
  validatePalmPesaTransactionId,
  validatePublicHttpsCallbackUrl,
  verifyPalmPesaCallbackSignature,
} from '../services/payments/palmPesaService.ts';
import {
  COUNTRY_MOBILE_NETWORKS,
  convertUsdToCountryAmount,
  normalizeCountryCode,
  resolveCountryOption,
} from '../../shared/config/paymentConfig.ts';
import type { PublicPaymentMethodsDTO } from '../../shared/types/models.ts';

export const paymentRouter = Router();

const ipGeoCache = new Map<string, { countryCode: string; expiresAt: number }>();

const checkoutLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  message: 'Too many checkout attempts. Please wait a few minutes and try again.',
});

function extractClientIp(req: Request): string {
  // Rely on Express req.ip (respecting `trust proxy: 1`) instead of raw client-spoofable X-Forwarded-For
  return (req.ip || req.socket?.remoteAddress || '').replace(/^::ffff:/, '').trim();
}

function isPublicIpAddress(ip: string): boolean {
  if (!ip) return false;
  if (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    ip.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip) ||
    ip.startsWith('fc') ||
    ip.startsWith('fd') ||
    ip.startsWith('fe80:')
  ) {
    return false;
  }
  return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip) || /^[0-9a-fA-F:]+$/.test(ip);
}

async function detectCustomerCountry(req: Request): Promise<{
  countryCode: string;
  source: PublicPaymentMethodsDTO['detectionSource'];
}> {
  const headerCandidates = [
    req.headers['cf-ipcountry'],
    req.headers['x-vercel-ip-country'],
    req.headers['x-appengine-country'],
    req.headers['x-country-code'],
  ];

  for (const h of headerCandidates) {
    const val = typeof h === 'string' ? h.trim().toUpperCase() : '';
    if (/^[A-Z]{2}$/.test(val) && val !== 'XX' && val !== 'T1') {
      return { countryCode: val, source: 'ip_header' };
    }
  }

  const clientIp = extractClientIp(req);
  if (isPublicIpAddress(clientIp)) {
    const cached = ipGeoCache.get(clientIp);
    if (cached && cached.expiresAt > Date.now()) {
      return { countryCode: cached.countryCode, source: 'ip_lookup' };
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1600);
      const geoRes = await fetch(`https://ipwho.is/${encodeURIComponent(clientIp)}?fields=success,country_code`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (geoRes.ok) {
        const geo = (await geoRes.json()) as { success?: boolean; country_code?: string };
        const cc = typeof geo.country_code === 'string' ? geo.country_code.trim().toUpperCase() : '';
        if (geo.success && /^[A-Z]{2}$/.test(cc)) {
          ipGeoCache.set(clientIp, {
            countryCode: cc,
            expiresAt: Date.now() + 15 * 60 * 1000,
          });
          return { countryCode: cc, source: 'ip_lookup' };
        }
      }
    } catch {
      // Fall through cleanly if external geo lookup times out or is offline
    }
  }

  const acceptLang = typeof req.headers['accept-language'] === 'string' ? req.headers['accept-language'] : '';
  const localeMatch = acceptLang.match(/\b[a-z]{2}-([A-Z]{2})\b/);
  if (localeMatch && /^[A-Z]{2}$/.test(localeMatch[1])) {
    return { countryCode: localeMatch[1], source: 'accept_language' };
  }

  return { countryCode: 'TZ', source: 'fallback' };
}

/**
 * GET /api/payments/methods?country=XX
 * Detects customer country via IP geolocation and returns ONLY gateways configured
 * in Admin Panel that support the selected/detected country.
 */
paymentRouter.get('/methods', async (req, res) => {
  try {
    const detected = await detectCustomerCountry(req);
    const requestedCountry =
      typeof req.query.country === 'string' && req.query.country.trim()
        ? normalizeCountryCode(req.query.country)
        : undefined;

    const methods = await getPublicPaymentMethods({
      countryCode: requestedCountry || detected.countryCode,
      detectedCountryCode: detected.countryCode,
      detectionSource: requestedCountry ? 'manual' : detected.source,
    });

    res.json({ methods });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Payment Methods', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Payment Methods Error]', err);
    res.status(500).json({ error: 'Failed to load payment methods.' });
  }
});

/**
 * POST /api/payments/checkout
 * Strictly validates that the requested gateway + method + country is genuinely configured
 * in Admin Panel. Never produces fake completion states when credentials are missing.
 */
paymentRouter.post('/checkout', checkoutLimiter, async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Please sign in before starting a payment checkout.' });
      return;
    }

    const body = (req.body ?? {}) as {
      userUid?: string;
      userEmail?: string;
      customerName?: string;
      buyerRemarks?: string;
      countryCode?: string;
      paymentMethod?: 'mobile_money' | 'card' | 'whatsapp';
      provider?: string;
      mobileNetwork?: string;
      currency?: 'TZS' | 'KES' | 'UGX' | 'USD' | 'EUR';
      amount?: number;
      planTier?: string;
      creditsAdded?: number;
      phoneNumber?: string;
    };

    // Always bind checkout strictly to the authenticated session identity
    const userUid = caller.uid;

    const detected = await detectCustomerCountry(req);
    const countryCode = normalizeCountryCode(body.countryCode || detected.countryCode);
    const countryOption = resolveCountryOption(countryCode);
    const paymentMethod =
      body.paymentMethod === 'mobile_money' || body.paymentMethod === 'whatsapp'
        ? body.paymentMethod
        : 'card';
    const provider = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : '';
    const currency = countryOption.currency;
    const requestedAmount =
      typeof body.amount === 'number' && Number.isFinite(body.amount)
        ? Math.max(0, Math.round(body.amount))
        : 0;
    const planTier =
      typeof body.planTier === 'string' && body.planTier.trim() ? body.planTier.trim() : 'Pay-As-You-Go';
    const requestedCredits =
      typeof body.creditsAdded === 'number' && Number.isFinite(body.creditsAdded)
        ? Math.max(0, Math.round(body.creditsAdded))
        : 25;
    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim().slice(0, 30) : null;

    // Server-side authoritative pricing lookup against PostgreSQL plan_configs (fallback to DEFAULT_PLAN_SEEDS)
    const dbPlan = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(planConfigs)
        .where(eq(planConfigs.id, planTier))
        .limit(1);
      return rows[0] ?? null;
    }).catch(() => null);
    const fallbackPlan = DEFAULT_PLAN_SEEDS.find(
      (p) => p.id.toLowerCase() === planTier.toLowerCase()
    );
    const authoritativeTiers = Array.isArray(dbPlan?.tiersJson)
      ? dbPlan.tiersJson
      : fallbackPlan?.tiers ?? [];
    const matchedTier =
      authoritativeTiers.find(
        (t) => Number(t.credits) === requestedCredits && Number(t.monthlyUsd) > 0
      ) ?? null;

    if (!matchedTier) {
      res.status(400).json({
        error: 'Selected plan tier or credit package is invalid. Please refresh pricing and try again.',
      });
      return;
    }

    const creditsAdded = Number(matchedTier.credits);
    const amount = convertUsdToCountryAmount(Number(matchedTier.monthlyUsd), countryOption);

    if (amount <= 0) {
      res.status(400).json({ error: 'Invalid payment amount.' });
      return;
    }

    if (requestedAmount > 0 && Math.abs(requestedAmount - amount) > 1) {
      res.status(400).json({
        error: `Price verification mismatch for ${planTier} (+${creditsAdded} credits). Please refresh pricing and retry.`,
      });
      return;
    }

    const methods = await getPublicPaymentMethods({
      countryCode,
      detectedCountryCode: detected.countryCode,
      detectionSource: 'manual',
    });

    const domainCfg = await getEffectiveDomainConfig();
    const userEmail =
      caller.email && caller.email.includes('@')
        ? caller.email.trim().toLowerCase()
        : `guest@${domainCfg.studioDomain}`;
    const market = countryOption.region === 'east_africa' ? 'local_tz' : 'international';
    const reference = `SLX-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    if (paymentMethod === 'whatsapp' || provider === 'whatsapp') {
      if (!methods.whatsappAvailable) {
        res.status(400).json({
          error: 'Manual WhatsApp checkout is not enabled or configured by the administrator yet.',
        });
        return;
      }
      const whatsappPhoneClean = methods.whatsappMerchantPhone.replace(/[^\d]/g, '');
      const saved = await withRlsContext(userUid, 'system_auth', async (tx) => {
        const rows = await tx
          .insert(paymentTransactions)
          .values({
            userUid,
            userEmail,
            market,
            provider: 'whatsapp',
            currency,
            amount,
            planTier,
            creditsAdded,
            phoneNumber,
            status: 'pending',
            reference,
          })
          .returning();
        return rows[0];
      });

      const msg = encodeURIComponent(
        `Hello Selvix Technology! Please activate ${planTier} (+${creditsAdded} credits) for ${currency} ${amount.toLocaleString()} (${countryOption.name}). Email: ${userEmail}. Ref: ${reference}`
      );

      res.json({
        ok: true,
        status: 'pending',
        reference,
        whatsappUrl: `https://wa.me/${whatsappPhoneClean}?text=${msg}`,
        transaction: {
          ...saved,
          createdAt: saved.createdAt.toISOString(),
        },
        message: 'WhatsApp billing order created (Pending Verification). Continue on WhatsApp to complete verification.',
      });
      return;
    }

    const matchedGateway = methods.availableGateways.find((g) => g.id === provider);
    if (!matchedGateway) {
      res.status(400).json({
        error: `Payment provider "${provider || 'selected gateway'}" is not configured or not supported for ${countryOption.name}.`,
      });
      return;
    }

    if (paymentMethod === 'mobile_money') {
      if (!matchedGateway.supportsMobileMoney) {
        res.status(400).json({
          error: `${matchedGateway.label} is not configured for Mobile Money in ${countryOption.name}.`,
        });
        return;
      }
      const validNetworks = COUNTRY_MOBILE_NETWORKS[countryCode] ?? [];
      if (validNetworks.length === 0) {
        res.status(400).json({
          error: `Mobile Money is not available in ${countryOption.name}.`,
        });
        return;
      }
      const normalizedDigits = (phoneNumber ?? '').replace(/[^\d]/g, '');
      if (normalizedDigits.length < 9) {
        res.status(400).json({
          error: 'Please enter a valid Mobile Money phone number (at least 9 digits).',
        });
        return;
      }
    } else if (paymentMethod === 'card' && !matchedGateway.supportsCard) {
      res.status(400).json({
        error: `${matchedGateway.label} is not configured for Card payments in ${countryOption.name}.`,
      });
      return;
    }

    const tokens = await getDecryptedIntegrationTokens();
    let checkoutUrl: string | undefined;

    if (matchedGateway.id === 'stripe' && paymentMethod === 'card' && tokens.stripeKey) {
      try {
        const origin = domainCfg.studioUrl || 'http://localhost:3000';
        const stripeParams = new URLSearchParams({
          mode: 'payment',
          success_url: `${origin}/?payment_ref=${reference}`,
          cancel_url: `${origin}/?payment_cancelled=${reference}`,
          'line_items[0][price_data][currency]': currency.toLowerCase(),
          'line_items[0][price_data][product_data][name]': `Selvix AI Builder — ${planTier} (+${creditsAdded} credits)`,
          'line_items[0][price_data][unit_amount]': String(
            currency === 'USD' || currency === 'EUR' ? amount * 100 : amount * 100
          ),
          'line_items[0][quantity]': '1',
          customer_email: userEmail,
          client_reference_id: reference,
        });
        const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tokens.stripeKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: stripeParams.toString(),
        });
        const stripeJson = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
        if (!stripeRes.ok || !stripeJson.url) {
          res.status(502).json({
            error: stripeJson.error?.message || 'Stripe could not create a live checkout session.',
          });
          return;
        }
        checkoutUrl = stripeJson.url;
      } catch (stripeErr) {
        console.error('[Stripe Checkout Error]', stripeErr);
        res.status(502).json({ error: 'Unable to reach Stripe API. Please check gateway credentials.' });
        return;
      }
    } else if (matchedGateway.id === 'flutterwave' && tokens.flutterwaveKey) {
      try {
        const origin = domainCfg.studioUrl || 'http://localhost:3000';
        const flwRes = await fetch('https://api.flutterwave.com/v3/payments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tokens.flutterwaveKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tx_ref: reference,
            amount,
            currency,
            redirect_url: `${origin}/?payment_ref=${reference}`,
            payment_options: paymentMethod === 'mobile_money' ? 'mobilemoney' : 'card',
            customer: {
              email: userEmail,
              phonenumber: phoneNumber || undefined,
              name: userEmail.split('@')[0],
            },
            customizations: {
              title: 'Selvix AI Builder',
              description: `${planTier} (+${creditsAdded} AI credits)`,
            },
          }),
        });
        const flwJson = (await flwRes.json()) as { status?: string; data?: { link?: string }; message?: string };
        if (!flwRes.ok || !flwJson.data?.link) {
          res.status(502).json({
            error: flwJson.message || 'Flutterwave could not initialize payment.',
          });
          return;
        }
        checkoutUrl = flwJson.data.link;
      } catch (flwErr) {
        console.error('[Flutterwave Checkout Error]', flwErr);
        res.status(502).json({ error: 'Unable to reach Flutterwave API. Please check gateway credentials.' });
        return;
      }
    }

    if (matchedGateway.id === 'palmpesa') {
      if (paymentMethod !== 'mobile_money') {
        res.status(400).json({ error: 'Selcom Pay supports Tanzania Mobile Money payments only.' });
        return;
      }
      if (!tokens.palmpesaKey) {
        res.status(503).json({
          error: 'Selcom Pay is not configured on the server yet. Please contact the administrator.',
        });
        return;
      }
      if (currency !== 'TZS') {
        res.status(400).json({ error: 'Selcom Pay only accepts TZS payments for Tanzania.' });
        return;
      }
      if (
        !Number.isInteger(amount) ||
        amount < PALMPESA_MIN_TZS_AMOUNT ||
        amount > PALMPESA_MAX_TZS_AMOUNT
      ) {
        res.status(400).json({
          error: `Amount must be an integer between TZS ${PALMPESA_MIN_TZS_AMOUNT.toLocaleString()} and TZS ${PALMPESA_MAX_TZS_AMOUNT.toLocaleString()}.`,
        });
        return;
      }

      const normalizedPhone = normalizePalmPesaPhone(phoneNumber);
      if (!normalizedPhone) {
        res.status(400).json({
          error: 'Enter a valid Tanzanian mobile money number (e.g. 0712345678, 0655123456, or +255712345678).',
        });
        return;
      }

      if (!validatePalmPesaTransactionId(reference)) {
        res.status(500).json({ error: 'Unable to generate a valid transaction ID.' });
        return;
      }

      const rawBaseUrl = (
        process.env.PALMPESA_CALLBACK_BASE_URL ||
        domainCfg.studioUrl ||
        `https://${domainCfg.studioDomain}`
      )
        .trim()
        .replace(/\/+$/, '');
      const callbackCheck = validatePublicHttpsCallbackUrl(
        `${rawBaseUrl}/api/payments/palmpesa/callback`
      );
      if (!callbackCheck.valid || !callbackCheck.url) {
        res.status(400).json({
          error:
            callbackCheck.reason ||
            'A public HTTPS callback URL is required for Selcom Pay mobile money payments.',
        });
        return;
      }

      // Resolve customer name/email from saved account when signed in, falling back to checkout form values
      const savedUser = await withRlsContext(userUid, 'system_auth', async (tx) => {
        const rows = await tx
          .select({ fullName: users.fullName, email: users.email })
          .from(users)
          .where(eq(users.uid, userUid))
          .limit(1);
        return rows[0] ?? null;
      });

      const resolvedEmail = (
        (typeof body.userEmail === 'string' && body.userEmail.includes('@')
          ? body.userEmail.trim().toLowerCase()
          : '') ||
        savedUser?.email?.trim().toLowerCase() ||
        ''
      );
      if (!resolvedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail) || resolvedEmail.startsWith('guest@')) {
        res.status(400).json({
          error: 'Please enter a valid email address so we can send your payment receipt.',
        });
        return;
      }

      const resolvedName = (
        (typeof body.customerName === 'string' ? body.customerName.trim() : '') ||
        savedUser?.fullName?.trim() ||
        resolvedEmail.split('@')[0] ||
        'Selvix Customer'
      ).slice(0, 255);

      const buyerRemarks = (
        typeof body.buyerRemarks === 'string' && body.buyerRemarks.trim()
          ? body.buyerRemarks.trim()
          : `${planTier} (+${creditsAdded} AI credits)`
      ).slice(0, 255);
      const merchantRemarks = `Selvix AI Builder ${planTier} Ref:${reference}`.slice(0, 255);

      // Save pending local record BEFORE initiating so late/fast callbacks always find it
      const pendingTx = await withRlsContext(userUid, 'system_auth', async (tx) => {
        const inserted = await tx
          .insert(paymentTransactions)
          .values({
            userUid,
            userEmail: resolvedEmail,
            customerName: resolvedName,
            market: 'local_tz',
            provider: body.mobileNetwork ? `palmpesa:${body.mobileNetwork}` : 'palmpesa',
            currency: 'TZS',
            amount,
            planTier,
            creditsAdded,
            phoneNumber: normalizedPhone,
            status: 'pending',
            providerStatus: 'INITIATING',
            reference,
            updatedAt: new Date(),
          })
          .returning();
        return inserted[0];
      });

      const initRes = await initiatePalmPesaPayment({
        apiToken: tokens.palmpesaKey,
        payload: {
          transaction_id: reference,
          amount,
          currency: 'TZS',
          phone: normalizedPhone,
          name: resolvedName,
          email: resolvedEmail,
          callback_url: callbackCheck.url,
          buyer_remarks: buyerRemarks,
          merchant_remarks: merchantRemarks,
        },
      });

      if (!initRes.ok || !initRes.data?.order_id) {
        const nextProviderStatus = initRes.isAmbiguous ? 'AMBIGUOUS' : 'INITIATION_FAILED';
        const nextStatus = initRes.isAmbiguous ? 'pending' : 'failed';
        await withRlsContext(userUid, 'system_auth', async (tx) => {
          await tx
            .update(paymentTransactions)
            .set({
              status: nextStatus,
              providerStatus: nextProviderStatus,
              failureReason: (initRes.error || 'PalmPesa initiation failed.').slice(0, 500),
              updatedAt: new Date(),
            })
            .where(eq(paymentTransactions.id, pendingTx.id));
        });

        res.status(initRes.isAmbiguous ? 202 : 502).json({
          ok: initRes.isAmbiguous,
          status: nextStatus,
          provider: 'palmpesa',
          providerStatus: nextProviderStatus,
          reference,
          requiresNewTransactionId: initRes.requiresNewTransactionId,
          error: initRes.error || 'Selcom Pay could not initiate mobile money payment.',
          message: initRes.error || 'Selcom Pay could not initiate mobile money payment.',
        });
        return;
      }

      const classified = classifyPalmPesaStatus(initRes.data.status || 'INITIATING');
      const orderId = initRes.data.order_id.trim();
      const updatedTx = await withRlsContext(userUid, 'system_auth', async (tx) => {
        const updated = await tx
          .update(paymentTransactions)
          .set({
            status: classified.txStatus,
            providerStatus: classified.providerStatus,
            externalOrderId: orderId,
            providerReference: initRes.data?.reference?.trim() || initRes.data?.selcom_reference?.trim() || null,
            providerChannel: initRes.data?.channel?.trim() || null,
            statusUrl: initRes.data?.status_url?.trim() || null,
            failureReason: initRes.data?.failure_reason?.trim() || null,
            updatedAt: new Date(),
          })
          .where(eq(paymentTransactions.id, pendingTx.id))
          .returning();
        return updated[0] ?? pendingTx;
      });

      res.status(202).json({
        ok: true,
        status: classified.txStatus,
        provider: 'palmpesa',
        providerStatus: classified.providerStatus,
        orderId,
        reference,
        transaction: {
          ...updatedTx,
          fulfilledAt: updatedTx.fulfilledAt ? updatedTx.fulfilledAt.toISOString() : null,
          updatedAt: updatedTx.updatedAt ? updatedTx.updatedAt.toISOString() : null,
          createdAt: updatedTx.createdAt.toISOString(),
        },
        message:
          'USSD payment prompt sent to your phone. Enter your mobile money PIN — this page will confirm automatically and email your receipt as soon as payment completes.',
      });
      return;
    }

    const saved = await withRlsContext(userUid, 'system_auth', async (tx) => {
      const inserted = await tx
        .insert(paymentTransactions)
        .values({
          userUid,
          userEmail,
          customerName:
            typeof body.customerName === 'string' && body.customerName.trim()
              ? body.customerName.trim().slice(0, 255)
              : null,
          market,
          provider:
            paymentMethod === 'mobile_money' && body.mobileNetwork
              ? `${matchedGateway.id}:${body.mobileNetwork}`
              : matchedGateway.id,
          currency,
          amount,
          planTier,
          creditsAdded,
          phoneNumber,
          status: 'pending',
          reference,
          updatedAt: new Date(),
        })
        .returning();
      return inserted[0];
    });

    res.json({
      ok: true,
      status: 'pending',
      reference,
      checkoutUrl,
      transaction: {
        ...saved,
        fulfilledAt: saved.fulfilledAt ? saved.fulfilledAt.toISOString() : null,
        updatedAt: saved.updatedAt ? saved.updatedAt.toISOString() : null,
        createdAt: saved.createdAt.toISOString(),
      },
      message: checkoutUrl
        ? `Checkout session created via ${matchedGateway.label}. Open the secure checkout link to complete payment.`
        : `Payment request submitted via ${matchedGateway.label} (Ref: ${reference}). Status: Pending provider/webhook confirmation — credits are added automatically once verified.`,
    });
  } catch (err) {
    console.error('[Payment Checkout Error]', err);
    res.status(500).json({ error: 'Payment checkout failed. Please try again.' });
  }
});

/**
 * GET /api/payments/palmpesa/status/:orderId
 * Server-side status check against PalmPesa GET /api/v2/async/payments/{order_id}.
 * Never exposes API token to the browser and fulfills credits strictly once.
 */
paymentRouter.get('/palmpesa/status/:orderId', async (req, res) => {
  try {
    const orderId = (req.params.orderId ?? '').trim();
    if (!orderId || orderId.length > 191 || !/^[A-Za-z0-9._:-]+$/.test(orderId)) {
      res.status(400).json({ error: 'Invalid PalmPesa order ID.' });
      return;
    }

    const savedRow = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(paymentTransactions)
        .where(eq(paymentTransactions.externalOrderId, orderId))
        .limit(1);
      return rows[0] ?? null;
    });

    if (!savedRow) {
      res.status(404).json({ error: 'Payment order not found.' });
      return;
    }

    const callerUid =
      typeof req.query.userUid === 'string' && req.query.userUid.trim()
        ? req.query.userUid.trim()
        : '';
    if (callerUid && callerUid !== savedRow.userUid) {
      res.status(403).json({ error: 'You do not have permission to view this payment order.' });
      return;
    }

    // Return already completed status immediately without calling provider again unnecessarily
    if (savedRow.status === 'completed' && savedRow.fulfilledAt) {
      res.json({
        ok: true,
        status: 'completed',
        providerStatus: 'COMPLETED',
        isFinal: true,
        fulfilled: true,
        fulfilledNow: false,
        orderId,
        reference: savedRow.reference,
        transaction: {
          ...savedRow,
          fulfilledAt: savedRow.fulfilledAt.toISOString(),
          updatedAt: savedRow.updatedAt ? savedRow.updatedAt.toISOString() : null,
          createdAt: savedRow.createdAt.toISOString(),
        },
      });
      return;
    }

    const tokens = await getDecryptedIntegrationTokens();
    if (!tokens.palmpesaKey) {
      res.status(503).json({ error: 'PalmPesa API token is not configured on the server.' });
      return;
    }

    const statusRes = await fetchPalmPesaPaymentStatus({
      apiToken: tokens.palmpesaKey,
      orderId,
    });

    if (!statusRes.ok || !statusRes.data) {
      res.status(statusRes.httpStatus === 404 ? 404 : 502).json({
        ok: false,
        status: savedRow.status,
        providerStatus: savedRow.providerStatus || 'PENDING',
        isFinal: false,
        error: statusRes.error || 'Unable to verify payment status with PalmPesa right now.',
      });
      return;
    }

    const updated = await applyPalmPesaStateUpdate({
      orderId: statusRes.data.order_id || orderId,
      transactionId: statusRes.data.transaction_id || savedRow.reference,
      incomingStatus: statusRes.data.status,
      incomingAmount: statusRes.data.amount,
      incomingCurrency: statusRes.data.currency,
      providerReference: statusRes.data.reference || statusRes.data.selcom_reference || null,
      providerChannel: statusRes.data.channel || null,
      failureReason: statusRes.data.failure_reason || null,
      statusUrl: statusRes.data.status_url || null,
    });

    if (
      updated.fulfilledNow &&
      updated.userEmailResolved &&
      updated.userEmailResolved.includes('@') &&
      !updated.userEmailResolved.startsWith('guest@') &&
      updated.transaction
    ) {
      void sendPaymentReceiptEmail({
        toEmail: updated.userEmailResolved,
        fullName: updated.userFullName || 'Builder',
        planTier: updated.transaction.planTier,
        creditsAdded: updated.transaction.creditsAdded,
        amount: updated.transaction.amount,
        currency: updated.transaction.currency,
        reference: updated.transaction.reference,
        orderId: updated.transaction.externalOrderId,
        providerReference: updated.transaction.providerReference,
        providerChannel: updated.transaction.providerChannel,
        phoneNumber: updated.transaction.phoneNumber,
        paidAt: updated.transaction.fulfilledAt || updated.transaction.updatedAt || new Date().toISOString(),
        paymentMethodLabel: 'Selcom Pay · Mobile Money',
      }).catch(() => {});
    }

    const finalTx = updated.transaction;
    const classified = classifyPalmPesaStatus(finalTx?.providerStatus || finalTx?.status || savedRow.providerStatus);

    res.json({
      ok: true,
      status: finalTx?.status || savedRow.status,
      providerStatus: classified.providerStatus,
      isFinal: classified.isFinal,
      fulfilled: Boolean(finalTx?.fulfilledAt),
      fulfilledNow: updated.fulfilledNow,
      orderId,
      reference: finalTx?.reference || savedRow.reference,
      failureReason: formatPalmPesaFailureReason(finalTx?.failureReason),
      transaction: finalTx,
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('PalmPesa Status', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[PalmPesa Status Error]', err);
    res.status(500).json({ error: 'Failed to check PalmPesa payment status.' });
  }
});

/**
 * POST /api/payments/palmpesa/callback
 * Mounted with express.raw({ type: 'application/json' }) BEFORE express.json() in server.ts.
 * Verifies raw-body HMAC-SHA256 when PALMPESA_SIGNING_SECRET is configured, deduplicates
 * by X-PalmPesa-Event-Id, and fulfills credits atomically at most once.
 */
export async function palmPesaCallbackHandler(req: Request, res: Response): Promise<void> {
  try {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : typeof req.body === 'string'
      ? Buffer.from(req.body, 'utf8')
      : Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');

    const tokens = await getDecryptedIntegrationTokens();
    const signingSecret = tokens.palmpesaSigningSecret;

    if (signingSecret) {
      const check = verifyPalmPesaCallbackSignature({
        rawBody,
        timestampHeader:
          typeof req.headers['x-palmpesa-timestamp'] === 'string'
            ? req.headers['x-palmpesa-timestamp']
            : undefined,
        signatureHeader:
          typeof req.headers['x-palmpesa-signature'] === 'string'
            ? req.headers['x-palmpesa-signature']
            : undefined,
        signingSecret,
      });
      if (!check.valid) {
        res.status(401).json({ received: false, error: check.reason || 'Invalid webhook signature.' });
        return;
      }
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
    } catch {
      res.status(400).json({ received: false, error: 'Invalid JSON payload.' });
      return;
    }

    const nestedData =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : payload;

    const eventId =
      (typeof req.headers['x-palmpesa-event-id'] === 'string'
        ? req.headers['x-palmpesa-event-id'].trim()
        : '') ||
      (typeof payload.event_id === 'string' ? payload.event_id.trim() : '');
    const eventName = typeof payload.event === 'string' ? payload.event.trim() : '';

    const orderId =
      typeof nestedData.order_id === 'string' ? nestedData.order_id.trim() : '';
    const transactionId =
      typeof nestedData.transaction_id === 'string' ? nestedData.transaction_id.trim() : '';
    const status = typeof nestedData.status === 'string' ? nestedData.status.trim() : '';
    const amount =
      typeof nestedData.amount === 'number' || typeof nestedData.amount === 'string'
        ? nestedData.amount
        : undefined;
    const currency =
      typeof nestedData.currency === 'string' ? nestedData.currency.trim() : undefined;
    const providerReference =
      typeof nestedData.reference === 'string'
        ? nestedData.reference.trim()
        : typeof nestedData.selcom_reference === 'string'
        ? nestedData.selcom_reference.trim()
        : undefined;
    const providerChannel =
      typeof nestedData.channel === 'string' ? nestedData.channel.trim() : undefined;
    const failureReason =
      typeof nestedData.failure_reason === 'string' ? nestedData.failure_reason.trim() : undefined;
    const statusUrl =
      typeof nestedData.status_url === 'string' ? nestedData.status_url.trim() : undefined;

    if (!orderId && !transactionId) {
      res.status(200).json({ received: true });
      return;
    }

    const result = await applyPalmPesaStateUpdate({
      orderId,
      transactionId,
      incomingStatus: status || undefined,
      incomingEventName: eventName || undefined,
      incomingAmount: amount,
      incomingCurrency: currency,
      eventId: eventId || undefined,
      providerReference,
      providerChannel,
      failureReason,
      statusUrl,
    });

    const processedAt =
      typeof nestedData.processed_at === 'string' && nestedData.processed_at.trim()
        ? nestedData.processed_at.trim()
        : undefined;

    if (
      result.fulfilledNow &&
      result.userEmailResolved &&
      result.userEmailResolved.includes('@') &&
      !result.userEmailResolved.startsWith('guest@') &&
      result.transaction
    ) {
      void sendPaymentReceiptEmail({
        toEmail: result.userEmailResolved,
        fullName: result.userFullName || 'Builder',
        planTier: result.transaction.planTier,
        creditsAdded: result.transaction.creditsAdded,
        amount: result.transaction.amount,
        currency: result.transaction.currency,
        reference: result.transaction.reference,
        orderId: result.transaction.externalOrderId,
        providerReference: result.transaction.providerReference,
        providerChannel: result.transaction.providerChannel,
        phoneNumber: result.transaction.phoneNumber,
        paidAt: processedAt || result.transaction.fulfilledAt || new Date().toISOString(),
        paymentMethodLabel: 'Selcom Pay · Mobile Money',
      }).catch(() => {});
    }

    res.status(200).json({ received: true });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('PalmPesa Callback', err);
      res.status(503).json({ received: false, error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[PalmPesa Callback Error]', err);
    res.status(500).json({ received: false, error: 'Webhook processing error.' });
  }
}
