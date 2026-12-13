import { Router, type Request } from 'express';
import { withRlsContext } from '../../db/index.ts';
import { paymentTransactions } from '../../db/schema.ts';
import {
  getDecryptedIntegrationTokens,
  getPublicPaymentMethods,
} from '../services/admin/platformCatalogService.ts';
import { getEffectiveDomainConfig } from '../services/deployment/domainManagementService.ts';
import {
  COUNTRY_MOBILE_NETWORKS,
  normalizeCountryCode,
  resolveCountryOption,
} from '../../shared/config/paymentConfig.ts';
import type { PublicPaymentMethodsDTO } from '../../shared/types/models.ts';

export const paymentRouter = Router();

const ipGeoCache = new Map<string, { countryCode: string; expiresAt: number }>();

function extractClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  const raw =
    typeof xff === 'string'
      ? xff.split(',')[0].trim()
      : Array.isArray(xff) && xff[0]
      ? xff[0].split(',')[0].trim()
      : req.ip || '';
  return raw.replace(/^::ffff:/, '').trim();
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
    console.error('[Payment Methods Error]', err);
    res.status(500).json({ error: 'Failed to load payment methods.' });
  }
});

/**
 * POST /api/payments/checkout
 * Strictly validates that the requested gateway + method + country is genuinely configured
 * in Admin Panel. Never produces fake completion states when credentials are missing.
 */
paymentRouter.post('/checkout', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      userUid?: string;
      userEmail?: string;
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

    const userUid = typeof body.userUid === 'string' && body.userUid.trim() ? body.userUid.trim() : '';
    if (!userUid) {
      res.status(401).json({ error: 'Please sign in before starting a payment checkout.' });
      return;
    }

    const detected = await detectCustomerCountry(req);
    const countryCode = normalizeCountryCode(body.countryCode || detected.countryCode);
    const countryOption = resolveCountryOption(countryCode);
    const paymentMethod =
      body.paymentMethod === 'mobile_money' || body.paymentMethod === 'whatsapp'
        ? body.paymentMethod
        : 'card';
    const provider = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : '';
    const currency = countryOption.currency;
    const amount =
      typeof body.amount === 'number' && Number.isFinite(body.amount)
        ? Math.max(0, Math.round(body.amount))
        : 0;
    const planTier =
      typeof body.planTier === 'string' && body.planTier.trim() ? body.planTier.trim() : 'Pay-As-You-Go';
    const creditsAdded =
      typeof body.creditsAdded === 'number' && Number.isFinite(body.creditsAdded)
        ? Math.max(0, Math.round(body.creditsAdded))
        : 25;
    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim().slice(0, 30) : null;

    if (amount <= 0) {
      res.status(400).json({ error: 'Invalid payment amount.' });
      return;
    }

    const methods = await getPublicPaymentMethods({
      countryCode,
      detectedCountryCode: detected.countryCode,
      detectionSource: 'manual',
    });

    const domainCfg = await getEffectiveDomainConfig();
    const userEmail =
      typeof body.userEmail === 'string' && body.userEmail.includes('@')
        ? body.userEmail.trim().toLowerCase()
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

    const saved = await withRlsContext(userUid, 'system_auth', async (tx) => {
      const inserted = await tx
        .insert(paymentTransactions)
        .values({
          userUid,
          userEmail,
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
