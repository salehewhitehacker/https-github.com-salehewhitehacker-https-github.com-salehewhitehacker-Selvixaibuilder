import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Coins,
  CreditCard,
  ExternalLink,
  Globe,
  Loader2,
  Menu,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  PlanConfigDTO,
  PlanTier,
  PublicPaymentMethodsDTO,
  UserProfile,
} from '../../shared/types/models.ts';
import { fetchPaymentMethods, submitPaymentCheckout } from '../services/platformApi.ts';
import { getClientDomainConfig } from '../services/domainRuntime.ts';

interface PlansPageProps {
  userProfile: UserProfile;
  creditsUsedThisMonth: number;
  plansCatalog?: PlanConfigDTO[];
  publishDomain?: string;
  onUpdateProfile: (next: UserProfile) => void;
  onOpenMobileMenu: () => void;
}

interface CreditTierOption {
  credits: number;
  monthlyUsd: number;
}

const TZS_PER_USD = 2650;

const DEFAULT_PRO_CREDIT_TIERS: CreditTierOption[] = [
  { credits: 100, monthlyUsd: 25 },
  { credits: 200, monthlyUsd: 50 },
  { credits: 400, monthlyUsd: 100 },
  { credits: 800, monthlyUsd: 200 },
  { credits: 1200, monthlyUsd: 290 },
  { credits: 2000, monthlyUsd: 450 },
  { credits: 5000, monthlyUsd: 990 },
];

const DEFAULT_BUSINESS_CREDIT_TIERS: CreditTierOption[] = [
  { credits: 100, monthlyUsd: 50 },
  { credits: 200, monthlyUsd: 100 },
  { credits: 400, monthlyUsd: 200 },
  { credits: 800, monthlyUsd: 400 },
  { credits: 2000, monthlyUsd: 950 },
  { credits: 5000, monthlyUsd: 2100 },
  { credits: 10000, monthlyUsd: 3900 },
];

const CREDIT_PACK_PRESETS = [
  { credits: 25, usd: 1, tzsOverride: 2000, label: 'Pay-As-You-Go TZ' },
  { credits: 40, usd: 10, label: 'Starter Top-Up' },
  { credits: 100, usd: 25, label: 'Builder Pack' },
  { credits: 220, usd: 50, label: 'Growth Pack' },
  { credits: 480, usd: 100, label: 'Scale Pack' },
];

const MOBILE_NETWORKS = [
  { id: 'M-Pesa', label: 'Vodacom M-Pesa' },
  { id: 'Mixx by Yas', label: 'Mixx by Yas (Tigo Pesa)' },
  { id: 'Airtel Money', label: 'Airtel Money' },
  { id: 'HaloPesa', label: 'Halotel HaloPesa' },
];

export const PlansPage: React.FC<PlansPageProps> = ({
  userProfile,
  creditsUsedThisMonth,
  plansCatalog,
  publishDomain,
  onUpdateProfile,
  onOpenMobileMenu,
}) => {
  const activePublishDomain = publishDomain || getClientDomainConfig().publishDomain;
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(
    userProfile.billingCycle ?? 'monthly'
  );
  const [paymentMarket, setPaymentMarket] = useState<'local_tz' | 'international'>('local_tz');
  const [mobileNetwork, setMobileNetwork] = useState('M-Pesa');
  const [localGateway, setLocalGateway] = useState<'azampay' | 'selcom' | 'flutterwave' | 'whatsapp'>('azampay');
  const [intlProvider, setIntlProvider] = useState<'stripe' | 'paypal'>('stripe');
  const [phoneInput, setPhoneInput] = useState('');

  const [paymentMethods, setPaymentMethods] = useState<PublicPaymentMethodsDTO | null>(null);
  const [proTierIdx, setProTierIdx] = useState(0);
  const [bizTierIdx, setBizTierIdx] = useState(0);
  const [customTopUpCredits, setCustomTopUpCredits] = useState(100);
  const [customCreditsDraft, setCustomCreditsDraft] = useState('100');

  const updateCustomCredits = (next: number) => {
    const clamped = Math.min(1500, Math.max(40, Math.round(next)));
    setCustomTopUpCredits(clamped);
    setCustomCreditsDraft(String(clamped));
  };

  const [checkoutNotice, setCheckoutNotice] = useState<{
    title: string;
    planTier: PlanTier;
    monthlyCreditsLimit: number;
    addTopUpCredits: number;
    amountUsd: number;
    fixedTzs?: number;
  } | null>(null);

  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutResult, setCheckoutResult] = useState<{
    status: 'pending' | 'completed' | 'failed';
    reference: string;
    message: string;
    whatsappUrl?: string;
  } | null>(null);

  useEffect(() => {
    fetchPaymentMethods()
      .then((m) => setPaymentMethods(m))
      .catch(() => {});
  }, []);

  const planById = useMemo(
    () => new Map((plansCatalog ?? []).map((p) => [p.id, p])),
    [plansCatalog]
  );

  const freePlan = planById.get('free');
  const paygoPlan = planById.get('pay_as_you_go');
  const proPlan = planById.get('pro');
  const bizPlan = planById.get('business');
  const whiteLabelPlan = planById.get('white_label');
  const enterprisePlan = planById.get('enterprise');

  const proCreditTiers =
    proPlan?.tiers && proPlan.tiers.length > 0 ? proPlan.tiers : DEFAULT_PRO_CREDIT_TIERS;
  const bizCreditTiers =
    bizPlan?.tiers && bizPlan.tiers.length > 0 ? bizPlan.tiers : DEFAULT_BUSINESS_CREDIT_TIERS;

  const proSelected = proCreditTiers[proTierIdx] ?? proCreditTiers[0];
  const bizSelected = bizCreditTiers[bizTierIdx] ?? bizCreditTiers[0];

  const getPrice = (monthlyUsd: number) =>
    billingCycle === 'annual' ? Math.round(monthlyUsd * 0.8) : monthlyUsd;

  const formatDisplayPrice = (usdAmount: number, fixedTzs?: number) => {
    if (paymentMarket === 'local_tz') {
      const tzs = fixedTzs ?? Math.round(usdAmount * TZS_PER_USD);
      return `TZS ${tzs.toLocaleString()}`;
    }
    return `$${usdAmount}`;
  };

  const customTopUpUsd = useMemo(() => {
    const rate = customTopUpCredits >= 400 ? 0.21 : customTopUpCredits >= 200 ? 0.23 : 0.25;
    return Math.round(customTopUpCredits * rate);
  }, [customTopUpCredits]);

  const activeMonthlyLimit = userProfile.monthlyCreditsLimit ?? 30;
  const activeTopUp = userProfile.topUpCredits ?? 0;
  const totalAvailableCredits = activeMonthlyLimit + activeTopUp;
  const remainingCredits = Math.max(0, totalAvailableCredits - creditsUsedThisMonth);

  const openCheckout = (notice: NonNullable<typeof checkoutNotice>) => {
    setCheckoutError(null);
    setCheckoutResult(null);
    setCheckoutNotice(notice);
  };

  const executeCheckout = async (overrideProvider?: string) => {
    if (!checkoutNotice) return;
    const chosenProvider =
      overrideProvider ?? (paymentMarket === 'local_tz' ? localGateway : intlProvider);

    if (
      paymentMarket === 'local_tz' &&
      chosenProvider !== 'whatsapp' &&
      checkoutNotice.amountUsd > 0 &&
      phoneInput.trim().length < 8
    ) {
      setCheckoutError('Weka namba yako ya simu (M-Pesa / Mixx by Yas / Airtel / HaloPesa).');
      return;
    }

    setSubmittingCheckout(true);
    setCheckoutError(null);
    try {
      const currency = paymentMarket === 'local_tz' ? 'TZS' : 'USD';
      const amount =
        paymentMarket === 'local_tz'
          ? checkoutNotice.fixedTzs ?? Math.round(checkoutNotice.amountUsd * TZS_PER_USD)
          : checkoutNotice.amountUsd;

      const res = await submitPaymentCheckout({
        userUid: userProfile.id,
        userEmail: userProfile.email,
        market: paymentMarket,
        provider: chosenProvider,
        mobileNetwork: paymentMarket === 'local_tz' ? mobileNetwork : undefined,
        currency,
        amount,
        planTier: checkoutNotice.planTier,
        creditsAdded:
          checkoutNotice.addTopUpCredits > 0
            ? checkoutNotice.addTopUpCredits
            : checkoutNotice.monthlyCreditsLimit,
        phoneNumber: phoneInput.trim() || undefined,
      });

      setCheckoutResult({
        status: res.status,
        reference: res.reference,
        message: res.message,
        whatsappUrl: res.whatsappUrl,
      });

      if (res.status === 'completed') {
        onUpdateProfile({
          ...userProfile,
          planTier: checkoutNotice.planTier,
          monthlyCreditsLimit: checkoutNotice.monthlyCreditsLimit,
          topUpCredits: (userProfile.topUpCredits ?? 0) + checkoutNotice.addTopUpCredits,
          billingCycle,
        });
      }

      if (chosenProvider === 'whatsapp' && res.whatsappUrl) {
        window.open(res.whatsappUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout request failed.');
    } finally {
      setSubmittingCheckout(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-full bg-slate-50 dark:bg-[#05070D]">
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300"
          >
            <Menu className="w-4 h-4" />
          </button>
          <h1 className="text-base font-bold text-slate-900 dark:text-white whitespace-nowrap">
            Plans &amp; Smart Billing
          </h1>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          <span>
            Plan: <strong className="text-slate-900 dark:text-white">{userProfile.planTier}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Credits left:{' '}
            <strong className="text-orange-600 dark:text-orange-400">{remainingCredits}</strong> /{' '}
            {totalAvailableCredits}
          </span>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-8">
        {/* Hero Header + Smart Market & Billing Controls */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-1.5">
            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Anza kwa TZS 2,000 au upgrade hadi White-Label SaaS
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Lipa kwa urahisi kupitia M-Pesa, Mixx by Yas, Airtel Money, HaloPesa, WhatsApp Order, au Kadi ya Kimataifa (Stripe / PayPal).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Smart Payment Routing Toggle */}
            <div className="inline-flex items-center gap-1 bg-slate-200/80 dark:bg-[#0D1322] p-1 rounded-xl border border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setPaymentMarket('local_tz')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  paymentMarket === 'local_tz'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Lipa kwa Simu (TZ / EA)</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMarket('international')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  paymentMarket === 'international'
                    ? 'bg-[#0B57D0] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Pay with Card (Global)</span>
              </button>
            </div>

            {/* Monthly / Annual */}
            <div className="inline-flex items-center gap-1 bg-slate-200/80 dark:bg-[#0D1322] p-1 rounded-xl border border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  billingCycle === 'monthly'
                    ? 'bg-white dark:bg-[#0B57D0] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  billingCycle === 'annual'
                    ? 'bg-white dark:bg-[#0B57D0] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Annual -20%
              </button>
            </div>
          </div>
        </div>

        {/* Highlight Banner for Pay-As-You-Go TZ 2,000 + Local Mobile Networks */}
        {paymentMarket === 'local_tz' && (
          <div className="rounded-2xl border border-orange-500/35 bg-gradient-to-r from-orange-500/10 via-white dark:via-[#0D1322] to-[#155EEF]/10 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-600 dark:text-orange-400">
                <Smartphone className="w-4 h-4" />
                <span>Lipa kwa Simu — Tanzania &amp; Afrika Mashariki (TZS)</span>
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {paygoPlan?.name || 'Pay-As-You-Go'} — TZS 2,000 kwa {paygoPlan?.defaultMonthlyCredits ?? 25} AI Credits + Free Auto-Fix
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                M-Pesa · Mixx by Yas · Airtel Money · HaloPesa · au Agiza moja kwa moja WhatsApp ({paymentMethods?.whatsappMerchantPhone || '+255 700 000 000'})
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  openCheckout({
                    title: 'Pay-As-You-Go Starter (TZS 2,000 — 25 Credits)',
                    planTier: 'Pay-As-You-Go',
                    monthlyCreditsLimit: paygoPlan?.defaultMonthlyCredits ?? 25,
                    addTopUpCredits: 25,
                    amountUsd: 1,
                    fixedTzs: 2000,
                  })
                }
                className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors"
              >
                Nunua TZS 2,000 Sasa
              </button>
            </div>
          </div>
        )}

        {/* Pricing Tiers Grid (Free, Pay-As-You-Go, Pro, Business, White-Label, Enterprise) */}
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
          {/* Free */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {freePlan?.name || 'Free'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {freePlan?.subtitle || 'For exploring AI app creation'}
                </p>
              </div>
              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-3xl font-bold text-slate-900 dark:text-white">
                  {formatDisplayPrice(freePlan ? freePlan.monthlyPriceUsd : 0, 0)}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">/ month</span>
              </div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 py-2 border-y border-slate-100 dark:border-white/10">
                5 daily credits · up to {(freePlan?.defaultMonthlyCredits ?? 30).toLocaleString()} / month
              </div>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {(freePlan?.features?.length
                  ? freePlan.features
                  : [
                      `Public projects & *.${activePublishDomain} preview`,
                      'Zero-cost Free Auto-Fix & One-Click Undo',
                      'Clean HTML5/PHP cPanel ZIP export',
                      'Selvix viral badge on live site',
                    ]
                ).map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() =>
                openCheckout({
                  title: `Switch to ${freePlan?.name || 'Free'} Tier`,
                  planTier: 'Free',
                  monthlyCreditsLimit: freePlan?.defaultMonthlyCredits ?? 30,
                  addTopUpCredits: 0,
                  amountUsd: 0,
                  fixedTzs: 0,
                })
              }
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              {userProfile.planTier === 'Free' || userProfile.planTier === 'MVP Free'
                ? 'Current Plan'
                : 'Select Free'}
            </button>
          </div>

          {/* Pay-As-You-Go (TZS 2,000) */}
          <div className="rounded-2xl border border-orange-500/40 bg-white dark:bg-[#0D1322] p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {paygoPlan?.name || 'Pay-As-You-Go'}
                </h3>
                <span className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                  East Africa Top-Up
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 -mt-2">
                {paygoPlan?.subtitle || 'Anza mara moja kwa M-Pesa, Mixx by Yas, au Airtel Money'}
              </p>
              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-3xl font-bold text-slate-900 dark:text-white">
                  {formatDisplayPrice(paygoPlan?.monthlyPriceUsd ?? 1, 2000)}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">/ pack</span>
              </div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 py-2 border-y border-slate-100 dark:border-white/10">
                +{paygoPlan?.defaultMonthlyCredits ?? 25} instant AI credits · Free bug auto-fix
              </div>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {(paygoPlan?.features?.length
                  ? paygoPlan.features
                  : [
                      'M-Pesa, Mixx by Yas, Airtel Money & HaloPesa',
                      `Instant publish on *.${activePublishDomain}`,
                      'cPanel PHP/HTML ZIP + Click-to-Edit',
                      'WhatsApp fast order support',
                    ]
                ).map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-orange-500 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() =>
                openCheckout({
                  title: `${paygoPlan?.name || 'Pay-As-You-Go'} — +${paygoPlan?.defaultMonthlyCredits ?? 25} Credits`,
                  planTier: 'Pay-As-You-Go',
                  monthlyCreditsLimit: Math.max(activeMonthlyLimit, 30),
                  addTopUpCredits: paygoPlan?.defaultMonthlyCredits ?? 25,
                  amountUsd: paygoPlan?.monthlyPriceUsd ?? 1,
                  fixedTzs: 2000,
                })
              }
              className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors"
            >
              Buy Pack · {formatDisplayPrice(paygoPlan?.monthlyPriceUsd ?? 1, 2000)}
            </button>
          </div>

          {/* Pro (Highlighted) */}
          <div className="rounded-2xl border-2 border-[#0B57D0] dark:border-[#2589FF] bg-white dark:bg-[#0D1322] p-6 shadow-md flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {proPlan?.name || 'Pro'}
                </h3>
                <span className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                  Most Popular
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 -mt-2">
                {proPlan?.subtitle || 'For solo founders & shipping products fast'}
              </p>
              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-3xl font-bold text-slate-900 dark:text-white">
                  {formatDisplayPrice(getPrice(proSelected.monthlyUsd))}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  / mo {billingCycle === 'annual' ? 'yearly' : ''}
                </span>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Monthly Credit Volume
                </label>
                <select
                  value={Math.min(proTierIdx, proCreditTiers.length - 1)}
                  onChange={(e) => setProTierIdx(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white tabular-nums"
                >
                  {proCreditTiers.map((tier, i) => (
                    <option key={`${tier.credits}-${i}`} value={i}>
                      {tier.credits.toLocaleString()} credits/mo —{' '}
                      {formatDisplayPrice(getPrice(tier.monthlyUsd))}
                    </option>
                  ))}
                </select>
              </div>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {(proPlan?.features?.length
                  ? proPlan.features
                  : [
                      'Remove Selvix watermark badge on live sites',
                      'Pro Multi-Agent Coder (DeepSeek V3 / Gemini Pro)',
                      'Custom domain & Private Edge Hosting',
                      'Role-based team sharing (Owner, Admin, Can edit)',
                    ]
                ).map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-orange-500 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() =>
                openCheckout({
                  title: `${proPlan?.name || 'Pro'} Plan — ${proSelected.credits.toLocaleString()} credits/mo`,
                  planTier: 'Pro',
                  monthlyCreditsLimit: proSelected.credits,
                  addTopUpCredits: 0,
                  amountUsd: getPrice(proSelected.monthlyUsd),
                })
              }
              className="w-full py-2.5 px-4 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors"
            >
              Upgrade to Pro · {formatDisplayPrice(getPrice(proSelected.monthlyUsd))}
            </button>
          </div>

          {/* Business */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {bizPlan?.name || 'Business'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {bizPlan?.subtitle || 'For teams, agencies & scaling startups'}
                </p>
              </div>
              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-3xl font-bold text-slate-900 dark:text-white">
                  {formatDisplayPrice(getPrice(bizSelected.monthlyUsd))}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">/ month</span>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Team Credit Pool
                </label>
                <select
                  value={Math.min(bizTierIdx, bizCreditTiers.length - 1)}
                  onChange={(e) => setBizTierIdx(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white tabular-nums"
                >
                  {bizCreditTiers.map((tier, i) => (
                    <option key={`${tier.credits}-${i}`} value={i}>
                      {tier.credits.toLocaleString()} credits/mo —{' '}
                      {formatDisplayPrice(getPrice(tier.monthlyUsd))}
                    </option>
                  ))}
                </select>
              </div>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {(bizPlan?.features?.length
                  ? bizPlan.features
                  : [
                      'Everything in Pro across unlimited seats',
                      'Centralized workspace credit management',
                      'Granular RBAC: Owner, Admin, Can edit, View',
                      'Watermark-free custom domains',
                    ]
                ).map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() =>
                openCheckout({
                  title: `${bizPlan?.name || 'Business'} Plan — ${bizSelected.credits.toLocaleString()} credits/mo`,
                  planTier: 'Business',
                  monthlyCreditsLimit: bizSelected.credits,
                  addTopUpCredits: 0,
                  amountUsd: getPrice(bizSelected.monthlyUsd),
                })
              }
              className="w-full py-2.5 px-4 rounded-xl bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-orange-600 dark:hover:bg-orange-500 dark:hover:text-white text-xs font-semibold transition-colors"
            >
              Select Business · {formatDisplayPrice(getPrice(bizSelected.monthlyUsd))}
            </button>
          </div>

          {/* White-Label Agency */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {whiteLabelPlan?.name || 'White-Label'}
                </h3>
                <span className="text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA]">
                  100% Brand Free
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 -mt-2">
                {whiteLabelPlan?.subtitle || 'Client-ready white-label delivery with zero Selvix branding'}
              </p>
              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-3xl font-bold text-slate-900 dark:text-white">
                  {formatDisplayPrice(getPrice(whiteLabelPlan?.monthlyPriceUsd ?? 79))}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">/ month</span>
              </div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 py-2 border-y border-slate-100 dark:border-white/10">
                {(whiteLabelPlan?.defaultMonthlyCredits ?? 1500).toLocaleString()} monthly credits · Agency SLA
              </div>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {(whiteLabelPlan?.features?.length
                  ? whiteLabelPlan.features
                  : [
                      'Zero Selvix badge on previews, live sites & exports',
                      'Unlimited custom domains + clean cPanel HTML/PHP ZIPs',
                      'Multi-Agent DeepSeek V3 + Gemini 2.5 Pro priority',
                      'Private Edge Cloud deployment included',
                    ]
                ).map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() =>
                openCheckout({
                  title: `${whiteLabelPlan?.name || 'White-Label'} Plan — ${(whiteLabelPlan?.defaultMonthlyCredits ?? 1500).toLocaleString()} credits/mo`,
                  planTier: 'White-Label',
                  monthlyCreditsLimit: whiteLabelPlan?.defaultMonthlyCredits ?? 1500,
                  addTopUpCredits: 0,
                  amountUsd: getPrice(whiteLabelPlan?.monthlyPriceUsd ?? 79),
                })
              }
              className="w-full py-2.5 px-4 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors"
            >
              Go White-Label · {formatDisplayPrice(getPrice(whiteLabelPlan?.monthlyPriceUsd ?? 79))}
            </button>
          </div>

          {/* Enterprise */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {enterprisePlan?.name || 'Enterprise'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {enterprisePlan?.subtitle || 'For large African & global organizations'}
                </p>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-bold text-slate-900 dark:text-white">
                  {enterprisePlan && enterprisePlan.monthlyPriceUsd > 0
                    ? formatDisplayPrice(getPrice(enterprisePlan.monthlyPriceUsd))
                    : 'Custom'}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 py-2 border-y border-slate-100 dark:border-white/10">
                {(enterprisePlan?.defaultMonthlyCredits ?? 15000).toLocaleString()}+ monthly credits · SLA
              </div>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {(enterprisePlan?.features?.length
                  ? enterprisePlan.features
                  : [
                      'Dedicated AI inference capacity & rate limits',
                      'Custom invoicing (TZS, KES, USD, EUR)',
                      'Private VPC & PostgreSQL cloud deployment',
                      'Dedicated solutions architect & onboarding',
                    ]
                ).map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() =>
                openCheckout({
                  title: `${enterprisePlan?.name || 'Enterprise'} Custom Workspace`,
                  planTier: 'Enterprise',
                  monthlyCreditsLimit: enterprisePlan?.defaultMonthlyCredits ?? 15000,
                  addTopUpCredits: 0,
                  amountUsd: enterprisePlan?.monthlyPriceUsd
                    ? getPrice(enterprisePlan.monthlyPriceUsd)
                    : 299,
                })
              }
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              Contact / Order Enterprise
            </button>
          </div>
        </div>

        {/* Buy Extra Credits (Preset Packs + Dollar/TZS Slider) */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Buy Extra AI Credit Top-Ups
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Purchase one-time credits anytime — from TZS 2,000 (25 credits) up to 1,500+ credits.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {CREDIT_PACK_PRESETS.map((pack) => (
              <button
                key={pack.credits}
                type="button"
                onClick={() =>
                  openCheckout({
                    title: `${pack.label} — +${pack.credits.toLocaleString()} Top-Up Credits`,
                    planTier: userProfile.planTier,
                    monthlyCreditsLimit: activeMonthlyLimit,
                    addTopUpCredits: pack.credits,
                    amountUsd: pack.usd,
                    fixedTzs: pack.tzsOverride,
                  })
                }
                className="text-left p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B14] hover:border-orange-500/70 transition-colors space-y-1.5"
              >
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {pack.label}
                </div>
                <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {pack.credits.toLocaleString()} credits
                </div>
                <div className="text-xs font-semibold text-orange-600 dark:text-orange-400 tabular-nums">
                  {formatDisplayPrice(pack.usd, pack.tzsOverride)}
                </div>
              </button>
            ))}
          </div>

          <div className="pt-5 border-t border-slate-200 dark:border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Custom credit amount (40 to 1,500 credits)
              </span>
              <span className="font-mono font-bold text-[#0B57D0] dark:text-[#60A5FA] tabular-nums">
                {customTopUpCredits.toLocaleString()} credits · {formatDisplayPrice(customTopUpUsd)}
              </span>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              {/* Modern Stepper + Direct Input + Quick Selectors */}
              <div className="flex flex-wrap items-center gap-3 flex-1">
                <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] p-1">
                  <button
                    type="button"
                    onClick={() => updateCustomCredits(customTopUpCredits - 20)}
                    disabled={customTopUpCredits <= 40}
                    aria-label="Decrease credits"
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>

                  <div className="flex items-center px-2">
                    <input
                      type="number"
                      min={40}
                      max={1500}
                      step={20}
                      aria-label="Custom credit amount"
                      value={customCreditsDraft}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setCustomCreditsDraft(raw);
                        const parsed = Number(raw);
                        if (!Number.isNaN(parsed) && parsed >= 40 && parsed <= 1500) {
                          setCustomTopUpCredits(Math.round(parsed));
                        }
                      }}
                      onBlur={() => {
                        const parsed = Number(customCreditsDraft);
                        updateCustomCredits(Number.isNaN(parsed) ? 40 : parsed);
                      }}
                      className="w-16 bg-transparent text-center font-mono text-sm font-bold text-slate-900 dark:text-white focus:outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 pr-1">
                      credits
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateCustomCredits(customTopUpCredits + 20)}
                    disabled={customTopUpCredits >= 1500}
                    aria-label="Increase credits"
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[100, 250, 500, 750, 1000, 1500].map((preset) => {
                    const active = customTopUpCredits === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => updateCustomCredits(preset)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold tabular-nums border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#0B57D0] text-white border-[#0B57D0] shadow-xs'
                            : 'bg-slate-50 dark:bg-[#070B14] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-[#0B57D0]/60'
                        }`}
                      >
                        {preset.toLocaleString()}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  openCheckout({
                    title: `Custom Credit Top-Up — +${customTopUpCredits.toLocaleString()} Credits`,
                    planTier: userProfile.planTier,
                    monthlyCreditsLimit: activeMonthlyLimit,
                    addTopUpCredits: customTopUpCredits,
                    amountUsd: customTopUpUsd,
                  })
                }
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>
                  Buy {customTopUpCredits.toLocaleString()} Credits · {formatDisplayPrice(customTopUpUsd)}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Highlights Footer Row */}
        <div className="grid sm:grid-cols-3 gap-4 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-start gap-2.5 p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322]">
            <Zap className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">Free Bug Auto-Fix</div>
              <div className="mt-0.5">Error repairs cost 0 credits — only new builds consume credits.</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5 p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322]">
            <Users className="w-4 h-4 text-[#0B57D0] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">Team Roles &amp; Permissions</div>
              <div className="mt-0.5">Assign Owner, Admin, Can Edit, or Can View access on every project.</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5 p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322]">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">Local + Global Checkout</div>
              <div className="mt-0.5">AzamPay, Selcom, Flutterwave, WhatsApp Orders, Stripe &amp; PayPal.</div>
            </div>
          </div>
        </div>
      </main>

      {/* Full-Screen Smart Checkout View */}
      {checkoutNotice && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-50 dark:bg-[#05070D]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="plan-confirm-title"
        >
          <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#0B57D0]/10 text-[#0B57D0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="plan-confirm-title"
                  className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
                >
                  {checkoutNotice.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Total:{' '}
                  {formatDisplayPrice(checkoutNotice.amountUsd, checkoutNotice.fixedTzs)} ·{' '}
                  {paymentMarket === 'local_tz'
                    ? 'Lipa kwa Simu (TZS)'
                    : 'International Card (USD)'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCheckoutNotice(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>Back to Plans</span>
            </button>
          </header>

          <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8">
            <div className="max-w-3xl mx-auto space-y-6">
              <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1222] p-6 sm:p-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-white/10">
                  <div>
                    <div className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                      Selvix Smart Payment Checkout
                    </div>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                      {checkoutNotice.title}
                    </h3>
                  </div>
                  <div className="text-left sm:text-right tabular-nums">
                    <div className="text-2xl font-bold text-slate-900 dark:text-white">
                      {formatDisplayPrice(checkoutNotice.amountUsd, checkoutNotice.fixedTzs)}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {checkoutNotice.amountUsd > 0 ? `$${checkoutNotice.amountUsd} USD equiv.` : 'Free tier'}
                    </div>
                  </div>
                </div>

                {checkoutError && (
                  <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 flex items-center gap-2 text-xs text-red-700 dark:text-red-300">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{checkoutError}</span>
                  </div>
                )}

                {checkoutResult ? (
                  <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="w-5 h-5" />
                      <span>
                        {checkoutResult.status === 'completed'
                          ? 'Malipo Yamekamilika!'
                          : 'Ombi la Malipo Limehifadhiwa (Pending)'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {checkoutResult.message}
                    </p>
                    <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
                      Reference ID: <strong>{checkoutResult.reference}</strong>
                    </div>
                    {checkoutResult.whatsappUrl && (
                      <a
                        href={checkoutResult.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Kamilisha kupitia WhatsApp</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                ) : paymentMarket === 'local_tz' && checkoutNotice.amountUsd > 0 ? (
                  <div className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                          Mtandao wa Simu
                        </label>
                        <select
                          value={mobileNetwork}
                          onChange={(e) => setMobileNetwork(e.target.value)}
                          className="w-full px-3 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        >
                          {MOBILE_NETWORKS.map((net) => (
                            <option key={net.id} value={net.id}>
                              {net.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                          Gateway ya Malipo
                        </label>
                        <select
                          value={localGateway}
                          onChange={(e) =>
                            setLocalGateway(
                              e.target.value as 'azampay' | 'selcom' | 'flutterwave' | 'whatsapp'
                            )
                          }
                          className="w-full px-3 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        >
                          <option value="azampay">AzamPay Mobile Push</option>
                          <option value="selcom">Selcom Pay</option>
                          <option value="flutterwave">Flutterwave Africa</option>
                          <option value="whatsapp">Agiza kupitia WhatsApp</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                        Namba ya Simu ya Malipo (mfano: 0754XXXXXX au +255754XXXXXX)
                      </label>
                      <input
                        type="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+255 7XX XXX XXX"
                        className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                      />
                    </div>
                  </div>
                ) : checkoutNotice.amountUsd > 0 ? (
                  <div className="space-y-3">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Select International Payment Provider
                    </label>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setIntlProvider('stripe')}
                        className={`p-3.5 rounded-xl border text-left ${
                          intlProvider === 'stripe'
                            ? 'border-[#0B57D0] bg-blue-50/70 dark:bg-[#0B57D0]/15'
                            : 'border-slate-200 dark:border-white/15'
                        }`}
                      >
                        <div className="text-xs font-bold">Stripe / Visa &amp; Mastercard</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Instant USD/EUR card checkout
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIntlProvider('paypal')}
                        className={`p-3.5 rounded-xl border text-left ${
                          intlProvider === 'paypal'
                            ? 'border-[#0B57D0] bg-blue-50/70 dark:bg-[#0B57D0]/15'
                            : 'border-slate-200 dark:border-white/15'
                        }`}
                      >
                        <div className="text-xs font-bold">PayPal Express</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Pay with PayPal balance or linked bank
                        </div>
                      </button>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
                  {paymentMarket === 'local_tz' && checkoutNotice.amountUsd > 0 && !checkoutResult && (
                    <button
                      type="button"
                      disabled={submittingCheckout}
                      onClick={() => executeCheckout('whatsapp')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Agiza kupitia WhatsApp</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => setCheckoutNotice(null)}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {checkoutResult ? 'Done' : 'Cancel'}
                    </button>
                    {!checkoutResult && (
                      <button
                        type="button"
                        disabled={submittingCheckout}
                        onClick={() => executeCheckout()}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                      >
                        {submittingCheckout ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CreditCard className="w-4 h-4" />
                        )}
                        <span>
                          {checkoutNotice.amountUsd === 0
                            ? 'Switch to Free'
                            : paymentMarket === 'local_tz'
                            ? `Tuma Ombi (${formatDisplayPrice(checkoutNotice.amountUsd, checkoutNotice.fixedTzs)})`
                            : `Pay ${formatDisplayPrice(checkoutNotice.amountUsd)}`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

