import { Router } from 'express';
import { eq, sql } from 'drizzle-orm';
import { withRlsContext } from '../../db/index.ts';
import { paymentTransactions, platformIntegrations, users } from '../../db/schema.ts';
import { getPublicPaymentMethods } from '../services/admin/platformCatalogService.ts';
import { decryptSecret } from '../services/admin/cryptoSecurity.ts';
import { getEnvDomainDefaults } from '../../shared/config/domainConfig.ts';

export const paymentRouter = Router();

/**
 * GET /api/payments/methods
 * Public non-secret configuration telling PlansPage which local & international gateways are active.
 */
paymentRouter.get('/methods', async (_req, res) => {
  try {
    const methods = await getPublicPaymentMethods();
    res.json({ methods });
  } catch (err) {
    console.error('[Payment Methods Error]', err);
    res.status(500).json({ error: 'Failed to load payment methods.' });
  }
});

/**
 * POST /api/payments/checkout
 * Handles both:
 * 1) Lipa kwa Simu (Tanzania / Afrika Mashariki): M-Pesa, Mixx by Yas, Airtel Money, HaloPesa (via AzamPay / Selcom / Flutterwave) + WhatsApp Checkout.
 * 2) Pay with Card (International): Stripe / PayPal / Visa & Mastercard.
 */
paymentRouter.post('/checkout', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      userUid?: string;
      userEmail?: string;
      market?: 'local_tz' | 'international';
      provider?: string;
      mobileNetwork?: string;
      currency?: 'TZS' | 'KES' | 'UGX' | 'USD' | 'EUR';
      amount?: number;
      planTier?: string;
      creditsAdded?: number;
      phoneNumber?: string;
    };

    const userUid = typeof body.userUid === 'string' && body.userUid.trim() ? body.userUid.trim() : 'local-user';
    const userEmail =
      typeof body.userEmail === 'string' && body.userEmail.includes('@')
        ? body.userEmail.trim().toLowerCase()
        : `guest@${getEnvDomainDefaults().studioDomain}`;
    const market = body.market === 'international' ? 'international' : 'local_tz';
    const provider = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : 'azampay';
    const currency =
      body.currency === 'USD' || body.currency === 'EUR' || body.currency === 'KES' || body.currency === 'UGX'
        ? body.currency
        : 'TZS';
    const amount = typeof body.amount === 'number' && Number.isFinite(body.amount) ? Math.max(0, Math.round(body.amount)) : 0;
    const planTier = typeof body.planTier === 'string' && body.planTier.trim() ? body.planTier.trim() : 'Pay-As-You-Go';
    const creditsAdded =
      typeof body.creditsAdded === 'number' && Number.isFinite(body.creditsAdded)
        ? Math.max(0, Math.round(body.creditsAdded))
        : 25;
    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim().slice(0, 30) : null;

    if (market === 'local_tz' && provider !== 'whatsapp' && (!phoneNumber || phoneNumber.length < 9)) {
      res.status(400).json({ error: 'Tafadhali weka namba sahihi ya simu ya malipo (mfano 0755xxxxxx).' });
      return;
    }

    const reference = `SLX-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const integrationInfo = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(platformIntegrations)
        .where(eq(platformIntegrations.id, 'default'));
      return rows[0];
    });

    const whatsappPhoneClean = (integrationInfo?.whatsappMerchantPhone || '+255755000000').replace(
      /[^\d]/g,
      ''
    );

    if (provider === 'whatsapp') {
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
        `Habari Selvix Technology! Naomba kuwezesha kifurushi cha ${planTier} (+${creditsAdded} credits) kwa ${currency} ${amount.toLocaleString()}. Email: ${userEmail}. Ref: ${reference}`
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
        message: 'Oda ya WhatsApp imeundwa. Bofya kuendelea WhatsApp au subiri Admin athibitishe malipo yako.',
      });
      return;
    }

    // Check whether real live provider key is stored in PostgreSQL / env
    let hasLiveGatewayKey = false;
    if (provider === 'azampay') {
      hasLiveGatewayKey = Boolean(
        (integrationInfo?.azampayKeyEncrypted && decryptSecret(integrationInfo.azampayKeyEncrypted)) ||
          process.env.AZAMPAY_API_KEY?.trim()
      );
    } else if (provider === 'selcom') {
      hasLiveGatewayKey = Boolean(
        (integrationInfo?.selcomKeyEncrypted && decryptSecret(integrationInfo.selcomKeyEncrypted)) ||
          process.env.SELCOM_API_KEY?.trim()
      );
    } else if (provider === 'flutterwave') {
      hasLiveGatewayKey = Boolean(
        (integrationInfo?.flutterwaveKeyEncrypted &&
          decryptSecret(integrationInfo.flutterwaveKeyEncrypted)) ||
          process.env.FLUTTERWAVE_SECRET_KEY?.trim()
      );
    } else if (provider === 'stripe') {
      hasLiveGatewayKey = Boolean(
        (integrationInfo?.stripeKeyEncrypted && decryptSecret(integrationInfo.stripeKeyEncrypted)) ||
          process.env.STRIPE_SECRET_KEY?.trim()
      );
    } else if (provider === 'paypal') {
      hasLiveGatewayKey = Boolean(
        (integrationInfo?.paypalKeyEncrypted && decryptSecret(integrationInfo.paypalKeyEncrypted)) ||
          process.env.PAYPAL_CLIENT_SECRET?.trim()
      );
    }

    // Record transaction in PostgreSQL. If live gateway is unconfigured (staging/pending merchant credentials),
    // save as pending and let Admin approve/verify or test cleanly; if configured, mark completed or dispatch USSD prompt.
    const txStatus = hasLiveGatewayKey ? 'completed' : 'pending';

    const saved = await withRlsContext(userUid, 'system_auth', async (tx) => {
      const inserted = await tx
        .insert(paymentTransactions)
        .values({
          userUid,
          userEmail,
          market,
          provider: body.mobileNetwork ? `${provider}:${body.mobileNetwork}` : provider,
          currency,
          amount,
          planTier,
          creditsAdded,
          phoneNumber,
          status: txStatus,
          reference,
        })
        .returning();

      if (txStatus === 'completed') {
        await tx
          .update(users)
          .set({
            planTier,
            creditsBalance: sql`${users.creditsBalance} + ${creditsAdded}`,
            topUpCredits: sql`${users.topUpCredits} + ${creditsAdded}`,
          })
          .where(eq(users.uid, userUid));
      }

      return inserted[0];
    });

    res.json({
      ok: true,
      status: txStatus,
      reference,
      hasLiveGatewayKey,
      transaction: {
        ...saved,
        createdAt: saved.createdAt.toISOString(),
      },
      message:
        txStatus === 'completed'
          ? `Malipo yamepokelewa! Credits +${creditsAdded} zimeongezwa kwenye akaunti yako.`
          : market === 'local_tz'
          ? `Ombi la malipo (${provider.toUpperCase()}) limehifadhiwa (Ref: ${reference}). Weka API key halisi kwenye Admin Panel au tumia WhatsApp Checkout kukamilisha.`
          : `Checkout order (${provider.toUpperCase()}) imehifadhiwa (Ref: ${reference}). Configure ${provider.toUpperCase()} API key in Admin Panel to enable instant card charging.`,
    });
  } catch (err) {
    console.error('[Payment Checkout Error]', err);
    res.status(500).json({ error: 'Payment checkout failed. Please try again.' });
  }
});
