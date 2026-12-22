import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Coins,
  CreditCard,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Menu,
  MessageCircle,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { BrandMarkSvg } from '../components/BrandMarkSvg.tsx';
import type {
  AvailablePaymentGatewayDTO,
  PaymentMethodCategory,
  PlanConfigDTO,
  PlanTier,
  PublicPaymentMethodsDTO,
  UserProfile,
} from '../../shared/types/models.ts';
import {
  SUPPORTED_PAYMENT_COUNTRIES,
  convertUsdToCountryAmount,
  formatCurrencyAmount,
  normalizeCountryCode,
  resolveCountryOption,
} from '../../shared/config/paymentConfig.ts';
import {
  checkPalmPesaPaymentStatus,
  fetchPaymentMethods,
  submitPaymentCheckout,
} from '../services/platformApi.ts';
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
  { credits: 25, usd: 1, tzsOverride: 2000, label: 'Pay-As-You-Go Starter' },
  { credits: 40, usd: 10, label: 'Starter Top-Up' },
  { credits: 100, usd: 25, label: 'Builder Pack' },
  { credits: 220, usd: 50, label: 'Growth Pack' },
  { credits: 480, usd: 100, label: 'Scale Pack' },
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

  // Country & dynamic Admin-configured payment methods
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('');
  const [paymentMethods, setPaymentMethods] = useState<PublicPaymentMethodsDTO | null>(null);
  const [loadingMethods, setLoadingMethods] = useState<boolean>(true);
  const [methodsError, setMethodsError] = useState<string | null>(null);

  // Active checkout method/provider state
  const [activeMethodCategory, setActiveMethodCategory] =
    useState<PaymentMethodCategory>('mobile_money');
  const [selectedGatewayId, setSelectedGatewayId] = useState<string>('');
  const [mobileNetwork, setMobileNetwork] = useState<string>('');
  const [phoneInput, setPhoneInput] = useState('');
  const [customerNameInput, setCustomerNameInput] = useState(userProfile.fullName || '');
  const [customerEmailInput, setCustomerEmailInput] = useState(userProfile.email || '');
  const [checkingPalmPesaStatus, setCheckingPalmPesaStatus] = useState(false);
  const [statusCheckNote, setStatusCheckNote] = useState<string | null>(null);
  const [profileCreditedForRef, setProfileCreditedForRef] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile.fullName && !customerNameInput) {
      setCustomerNameInput(userProfile.fullName);
    }
    if (userProfile.email && !customerEmailInput) {
      setCustomerEmailInput(userProfile.email);
    }
  }, [userProfile.fullName, userProfile.email, customerNameInput, customerEmailInput]);

  const [proTierIdx, setProTierIdx] = useState(0);
  const [bizTierIdx, setBizTierIdx] = useState(0);
  const [customTopUpCredits, setCustomTopUpCredits] = useState(100);
  const [customCreditsDraft, setCustomCreditsDraft] = useState('100');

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
    provider?: string;
    providerStatus?: string;
    providerChannel?: string | null;
    providerReference?: string | null;
    orderId?: string;
    reference: string;
    amountPaid?: number;
    currencyPaid?: string;
    phoneNumber?: string | null;
    customerEmail?: string | null;
    paidAt?: string | null;
    message: string;
    checkoutUrl?: string;
    whatsappUrl?: string;
  } | null>(null);
  const autoPollRef = useRef<number | null>(null);
  const autoPollAttemptsRef = useRef(0);

  const loadPaymentMethods = async (countryOverride?: string) => {
    setLoadingMethods(true);
    setMethodsError(null);
    try {
      const m = await fetchPaymentMethods(countryOverride);
      setPaymentMethods(m);
      setSelectedCountryCode(m.selectedCountryCode);
    } catch (err) {
      setMethodsError(
        err instanceof Error ? err.message : 'Unable to detect country or load payment options.'
      );
      if (!selectedCountryCode) {
        setSelectedCountryCode('TZ');
      }
    } finally {
      setLoadingMethods(false);
    }
  };

  useEffect(() => {
    loadPaymentMethods();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCountryChange = (nextCode: string) => {
    const normalized = normalizeCountryCode(nextCode);
    setSelectedCountryCode(normalized);
    setCheckoutError(null);
    loadPaymentMethods(normalized);
  };

  const activeCountryOption = useMemo(
    () => paymentMethods?.selectedCountry || resolveCountryOption(selectedCountryCode || 'TZ'),
    [paymentMethods, selectedCountryCode]
  );

  const countryListOptions = useMemo(() => {
    const base = paymentMethods?.countries?.length
      ? paymentMethods.countries
      : SUPPORTED_PAYMENT_COUNTRIES;
    if (base.some((c) => c.code === activeCountryOption.code)) return base;
    return [activeCountryOption, ...base];
  }, [paymentMethods, activeCountryOption]);

  const mobileMoneyGateways = useMemo<AvailablePaymentGatewayDTO[]>(
    () => (paymentMethods?.availableGateways ?? []).filter((g) => g.supportsMobileMoney),
    [paymentMethods]
  );

  const cardGateways = useMemo<AvailablePaymentGatewayDTO[]>(
    () => (paymentMethods?.availableGateways ?? []).filter((g) => g.supportsCard),
    [paymentMethods]
  );

  const availableMobileNetworks = useMemo(
    () => paymentMethods?.mobileMoneyNetworks ?? [],
    [paymentMethods]
  );

  const hasMobileMoneyOption = Boolean(
    paymentMethods?.hasMobileMoney &&
      availableMobileNetworks.length > 0 &&
      mobileMoneyGateways.length > 0
  );
  const hasCardOption = Boolean(paymentMethods?.hasCardPayment && cardGateways.length > 0);
  const hasWhatsappOption = Boolean(paymentMethods?.whatsappAvailable);
  const hasAnyPaymentOption = hasMobileMoneyOption || hasCardOption || hasWhatsappOption;

  // Keep selected payment category, gateway, and mobile network valid as country/config changes
  useEffect(() => {
    if (activeMethodCategory === 'mobile_money' && !hasMobileMoneyOption) {
      if (hasCardOption) setActiveMethodCategory('card');
      else if (hasWhatsappOption) setActiveMethodCategory('whatsapp');
    } else if (activeMethodCategory === 'card' && !hasCardOption) {
      if (hasMobileMoneyOption) setActiveMethodCategory('mobile_money');
      else if (hasWhatsappOption) setActiveMethodCategory('whatsapp');
    } else if (activeMethodCategory === 'whatsapp' && !hasWhatsappOption) {
      if (hasMobileMoneyOption) setActiveMethodCategory('mobile_money');
      else if (hasCardOption) setActiveMethodCategory('card');
    }
  }, [activeMethodCategory, hasMobileMoneyOption, hasCardOption, hasWhatsappOption]);

  useEffect(() => {
    const candidates =
      activeMethodCategory === 'mobile_money'
        ? mobileMoneyGateways
        : activeMethodCategory === 'card'
        ? cardGateways
        : [];
    if (candidates.length === 0) {
      if (selectedGatewayId) setSelectedGatewayId('');
      return;
    }
    if (!candidates.some((g) => g.id === selectedGatewayId)) {
      setSelectedGatewayId(candidates[0].id);
    }
  }, [activeMethodCategory, mobileMoneyGateways, cardGateways, selectedGatewayId]);

  useEffect(() => {
    if (availableMobileNetworks.length === 0) {
      setMobileNetwork('');
      return;
    }
    if (!availableMobileNetworks.includes(mobileNetwork)) {
      setMobileNetwork(availableMobileNetworks[0]);
    }
  }, [availableMobileNetworks, mobileNetwork]);

  const updateCustomCredits = (next: number) => {
    const clamped = Math.min(1500, Math.max(40, Math.round(next)));
    setCustomTopUpCredits(clamped);
    setCustomCreditsDraft(String(clamped));
  };

  // Normalize DB plan IDs ('Free', 'Pay-As-You-Go', 'Pro', 'Business', 'White-Label', 'Enterprise')
  const planById = useMemo(() => {
    const map = new Map<string, PlanConfigDTO>();
    for (const p of plansCatalog ?? []) {
      map.set(p.id, p);
      map.set(p.id.toLowerCase().replace(/[^a-z0-9]+/g, '_'), p);
    }
    return map;
  }, [plansCatalog]);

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

  const computeCheckoutAmount = (usdAmount: number, fixedTzs?: number): number => {
    if (usdAmount <= 0) return 0;
    if (activeCountryOption.currency === 'TZS' && typeof fixedTzs === 'number' && fixedTzs > 0) {
      return fixedTzs;
    }
    return convertUsdToCountryAmount(usdAmount, activeCountryOption);
  };

  const formatDisplayPrice = (usdAmount: number, fixedTzs?: number) => {
    const amt = computeCheckoutAmount(usdAmount, fixedTzs);
    return formatCurrencyAmount(amt, activeCountryOption.currency);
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

  const executeCheckout = async (overrideCategory?: PaymentMethodCategory) => {
    if (!checkoutNotice) return;

    if (checkoutNotice.amountUsd <= 0) {
      onUpdateProfile({
        ...userProfile,
        planTier: checkoutNotice.planTier,
        monthlyCreditsLimit: checkoutNotice.monthlyCreditsLimit,
        billingCycle,
      });
      setCheckoutNotice(null);
      return;
    }

    const category = overrideCategory ?? activeMethodCategory;

    if (category === 'whatsapp') {
      if (!hasWhatsappOption) {
        setCheckoutError('Manual WhatsApp checkout is not currently enabled for this region.');
        return;
      }
    } else if (category === 'mobile_money') {
      if (!hasMobileMoneyOption || !selectedGatewayId) {
        setCheckoutError(
          `No Mobile Money payment gateway is currently configured for ${activeCountryOption.name}.`
        );
        return;
      }
      if (!mobileNetwork) {
        setCheckoutError('Please select your Mobile Money network.');
        return;
      }
      const digits = phoneInput.replace(/[^\d]/g, '');
      if (digits.length < 9) {
        setCheckoutError(
          'Please enter a valid Mobile Money phone number (at least 9 digits, e.g. +2557XXXXXXXX).'
        );
        return;
      }
    } else if (category === 'card') {
      if (!hasCardOption || !selectedGatewayId) {
        setCheckoutError(
          `No card payment gateway is currently configured for ${activeCountryOption.name}.`
        );
        return;
      }
    }

    const chosenProvider = category === 'whatsapp' ? 'whatsapp' : selectedGatewayId;

    const resolvedEmail = (customerEmailInput.trim() || userProfile.email || '').trim();
    const resolvedName = (customerNameInput.trim() || userProfile.fullName || '').trim();

    if (category === 'mobile_money' && chosenProvider === 'palmpesa') {
      if (!resolvedName) {
        setCheckoutError('Please enter your full name to continue with Selcom Pay.');
        return;
      }
      if (!resolvedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
        setCheckoutError('Please enter a valid email address so we can send your payment receipt.');
        return;
      }
    }

    setSubmittingCheckout(true);
    setCheckoutError(null);
    setStatusCheckNote(null);
    try {
      const currency = activeCountryOption.currency;
      const amount = computeCheckoutAmount(checkoutNotice.amountUsd, checkoutNotice.fixedTzs);

      const res = await submitPaymentCheckout({
        userUid: userProfile.id,
        userEmail: resolvedEmail,
        customerName: resolvedName || undefined,
        countryCode: activeCountryOption.code,
        paymentMethod: category,
        provider: chosenProvider,
        mobileNetwork: category === 'mobile_money' ? mobileNetwork : undefined,
        currency,
        amount,
        planTier: checkoutNotice.planTier,
        creditsAdded:
          checkoutNotice.addTopUpCredits > 0
            ? checkoutNotice.addTopUpCredits
            : checkoutNotice.monthlyCreditsLimit,
        phoneNumber: category === 'mobile_money' ? phoneInput.trim() : undefined,
      });

      setCheckoutResult({
        status: res.status,
        provider: res.provider || chosenProvider,
        providerStatus: res.providerStatus,
        providerChannel: res.transaction?.providerChannel || mobileNetwork || null,
        providerReference: res.transaction?.providerReference || null,
        orderId: res.orderId,
        reference: res.reference,
        amountPaid: amount,
        currencyPaid: currency,
        phoneNumber: category === 'mobile_money' ? phoneInput.trim() : null,
        customerEmail: resolvedEmail || null,
        paidAt: res.transaction?.fulfilledAt || res.transaction?.updatedAt || new Date().toISOString(),
        message: res.message,
        checkoutUrl: res.checkoutUrl,
        whatsappUrl: res.whatsappUrl,
      });

      if (res.status === 'pending' && (res.provider || chosenProvider) === 'palmpesa' && res.orderId) {
        autoPollAttemptsRef.current = 0;
        setStatusCheckNote('Waiting for PIN confirmation on your phone. Checking automatically...');
      }

      if (res.status === 'completed' && profileCreditedForRef !== res.reference) {
        setProfileCreditedForRef(res.reference);
        onUpdateProfile({
          ...userProfile,
          planTier: checkoutNotice.planTier,
          monthlyCreditsLimit: checkoutNotice.monthlyCreditsLimit,
          topUpCredits: (userProfile.topUpCredits ?? 0) + checkoutNotice.addTopUpCredits,
          billingCycle,
        });
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout request failed.');
    } finally {
      setSubmittingCheckout(false);
    }
  };

  const applyPalmPesaStatusPayload = (
    res: Awaited<ReturnType<typeof checkPalmPesaPaymentStatus>>,
    notice: NonNullable<typeof checkoutNotice>
  ): 'final' | 'pending' => {
    if (res.status === 'completed' || res.providerStatus === 'COMPLETED') {
      setCheckoutResult((prev) =>
        prev
          ? {
              ...prev,
              status: 'completed',
              providerStatus: 'COMPLETED',
              providerChannel: res.transaction?.providerChannel || prev.providerChannel,
              providerReference: res.transaction?.providerReference || prev.providerReference,
              paidAt: res.transaction?.fulfilledAt || res.transaction?.updatedAt || new Date().toISOString(),
              message:
                'Your payment has been received and your plan is now active. A full receipt has been sent to your email.',
            }
          : prev
      );
      setStatusCheckNote(null);
      if (profileCreditedForRef !== res.reference && (res.fulfilledNow || res.fulfilled)) {
        setProfileCreditedForRef(res.reference);
        onUpdateProfile({
          ...userProfile,
          planTier: notice.planTier,
          monthlyCreditsLimit: notice.monthlyCreditsLimit,
          topUpCredits: (userProfile.topUpCredits ?? 0) + notice.addTopUpCredits,
          billingCycle,
        });
      }
      return 'final';
    }

    if (res.isFinal || res.status === 'failed') {
      const reason =
        res.failureReason ||
        `Payment was not completed (${res.providerStatus || 'FAILED'}). You can try again with a new request.`;
      setCheckoutResult((prev) =>
        prev
          ? {
              ...prev,
              status: 'failed',
              providerStatus: res.providerStatus,
              message: reason,
            }
          : prev
      );
      setStatusCheckNote(null);
      return 'final';
    }

    setCheckoutResult((prev) =>
      prev
        ? {
            ...prev,
            providerStatus: res.providerStatus || prev.providerStatus,
          }
        : prev
    );
    return 'pending';
  };

  // Automatically poll Selcom Pay (PalmPesa API v2) after USSD prompt is sent
  useEffect(() => {
    const shouldPoll =
      Boolean(checkoutNotice) &&
      checkoutResult?.provider === 'palmpesa' &&
      Boolean(checkoutResult?.orderId) &&
      checkoutResult?.status === 'pending';

    if (!shouldPoll || !checkoutResult?.orderId || !checkoutNotice) {
      if (autoPollRef.current !== null) {
        window.clearTimeout(autoPollRef.current);
        autoPollRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const orderId = checkoutResult.orderId;
    const maxAutoAttempts = 40; // ~2.3 minutes at 3.5s interval (well under 120 req/min rate limit)

    const tick = async () => {
      if (cancelled) return;
      if (autoPollAttemptsRef.current >= maxAutoAttempts) {
        setStatusCheckNote(
          'Still waiting for confirmation. If you already entered your PIN, tap "Refresh Status" below.'
        );
        return;
      }
      autoPollAttemptsRef.current += 1;
      try {
        const res = await checkPalmPesaPaymentStatus(orderId, userProfile.id);
        if (cancelled) return;
        const outcome = applyPalmPesaStatusPayload(res, checkoutNotice);
        if (outcome === 'final') return;
        setStatusCheckNote(
          `Waiting for PIN confirmation on your phone (${res.providerStatus || 'PENDING'})...`
        );
      } catch {
        // Keep polling gently on transient errors
      }
      if (!cancelled) {
        autoPollRef.current = window.setTimeout(tick, 3500);
      }
    };

    autoPollRef.current = window.setTimeout(tick, 3000);
    return () => {
      cancelled = true;
      if (autoPollRef.current !== null) {
        window.clearTimeout(autoPollRef.current);
        autoPollRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutNotice, checkoutResult?.orderId, checkoutResult?.provider, checkoutResult?.status, userProfile.id]);

  const handleCheckPalmPesaStatus = async () => {
    if (!checkoutResult?.orderId || checkingPalmPesaStatus || !checkoutNotice) return;
    setCheckingPalmPesaStatus(true);
    setCheckoutError(null);
    setStatusCheckNote('Checking payment status with Selcom Pay...');

    try {
      const res = await checkPalmPesaPaymentStatus(checkoutResult.orderId, userProfile.id);
      const outcome = applyPalmPesaStatusPayload(res, checkoutNotice);
      if (outcome === 'pending') {
        autoPollAttemptsRef.current = 0;
        setStatusCheckNote(
          `Still ${res.providerStatus || 'PENDING'}. Complete the USSD PIN prompt on your phone — we will update automatically.`
        );
      }
    } catch (err) {
      setStatusCheckNote(null);
      setCheckoutError(err instanceof Error ? err.message : 'Unable to check payment status.');
    } finally {
      setCheckingPalmPesaStatus(false);
    }
  };

  const detectionBadgeText = useMemo(() => {
    if (loadingMethods && !paymentMethods) return 'Detecting country...';
    if (!paymentMethods) return `${activeCountryOption.flag} ${activeCountryOption.name}`;
    if (paymentMethods.detectionSource === 'manual') {
      return `Selected: ${activeCountryOption.flag} ${activeCountryOption.name}`;
    }
    return `Auto-detected: ${activeCountryOption.flag} ${activeCountryOption.name}`;
  }, [loadingMethods, paymentMethods, activeCountryOption]);

  const activeGatewaysCount = paymentMethods?.availableGateways.length ?? 0;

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
        {/* Hero Header + IP Geolocation Country Selector + Billing Cycle */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-1.5">
            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Flexible AI Builder Plans for Local &amp; Global Teams
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              {hasMobileMoneyOption && hasCardOption
                ? `Showing Mobile Money (${availableMobileNetworks.join(', ')}) and Card payment gateways available in ${activeCountryOption.name}.`
                : hasMobileMoneyOption
                ? `Showing Mobile Money payment options (${availableMobileNetworks.join(', ')}) configured for ${activeCountryOption.name}.`
                : hasCardOption
                ? `Showing card payment gateways configured for ${activeCountryOption.name} (${activeCountryOption.currency}).`
                : `Pricing displayed in ${activeCountryOption.currency}. Switch country above to see supported payment methods.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Country Selector (Auto-detected + Manual Override) */}
            <div className="inline-flex items-center gap-2 bg-white dark:bg-[#0D1322] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 shadow-xs">
              <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0" />
              <select
                aria-label="Billing Country"
                value={activeCountryOption.code}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-white focus:outline-none cursor-pointer"
              >
                {countryListOptions.map((c) => (
                  <option
                    key={c.code}
                    value={c.code}
                    className="bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                  >
                    {c.flag} {c.name} ({c.currency})
                  </option>
                ))}
              </select>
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

        {/* Country Payment Readiness Banner */}
        <div className="rounded-2xl border border-[#0B57D0]/25 bg-gradient-to-r from-[#0B57D0]/8 via-white dark:via-[#0D1322] to-orange-500/10 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0B57D0] dark:text-[#60A5FA]">
              <Globe className="w-4 h-4 text-orange-500" />
              <span>{detectionBadgeText}</span>
              <span className="text-slate-400">·</span>
              <span className="text-orange-600 dark:text-orange-400">
                Currency: {activeCountryOption.currency}
              </span>
            </div>

            {loadingMethods ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Checking configured payment providers for {activeCountryOption.name}...</span>
              </div>
            ) : methodsError ? (
              <div className="text-xs text-amber-700 dark:text-amber-300">{methodsError}</div>
            ) : hasAnyPaymentOption ? (
              <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
                {hasMobileMoneyOption && (
                  <span className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-100">
                    <Smartphone className="w-3.5 h-3.5 text-orange-500" />
                    Mobile Money ({availableMobileNetworks.join(' · ')})
                  </span>
                )}
                {hasCardOption && (
                  <span className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-100">
                    <CreditCard className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
                    Card Payments ({cardGateways.map((g) => g.label).join(', ')})
                  </span>
                )}
                {hasWhatsappOption && (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp Merchant Order
                  </span>
                )}
              </div>
            ) : (
              <div className="text-xs text-amber-700 dark:text-amber-300">
                No payment gateways are currently active for {activeCountryOption.name}. Please switch your billing country above or contact support.
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                openCheckout({
                  title: `${paygoPlan?.name || 'Pay-As-You-Go'} Starter (+${
                    paygoPlan?.defaultMonthlyCredits ?? 25
                  } Credits)`,
                  planTier: 'Pay-As-You-Go',
                  monthlyCreditsLimit: paygoPlan?.defaultMonthlyCredits ?? 25,
                  addTopUpCredits: paygoPlan?.defaultMonthlyCredits ?? 25,
                  amountUsd: paygoPlan?.monthlyPriceUsd ?? 1,
                  fixedTzs: 2000,
                })
              }
              className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors tabular-nums"
            >
              Get Starter Pack · {formatDisplayPrice(paygoPlan?.monthlyPriceUsd ?? 1, 2000)}
            </button>
          </div>
        </div>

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
                      'Universal Web Bundle (.zip) for any host',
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

          {/* Pay-As-You-Go */}
          <div className="rounded-2xl border border-orange-500/40 bg-white dark:bg-[#0D1322] p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {paygoPlan?.name || 'Pay-As-You-Go'}
                </h3>
                <span className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                  Flexible Top-Up
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 -mt-2">
                {paygoPlan?.subtitle || 'Quick credit starter pack without recurring commitment'}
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
                      'Instant Mobile Money or Card checkout (per configured country)',
                      `Instant preview on *.${activePublishDomain}`,
                      'Universal Web Bundle (.zip) + Click-to-Edit',
                      'Zero recurring monthly lock-in',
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
                  title: `${paygoPlan?.name || 'Pay-As-You-Go'} — +${
                    paygoPlan?.defaultMonthlyCredits ?? 25
                  } Credits`,
                  planTier: 'Pay-As-You-Go',
                  monthlyCreditsLimit: Math.max(activeMonthlyLimit, 30),
                  addTopUpCredits: paygoPlan?.defaultMonthlyCredits ?? 25,
                  amountUsd: paygoPlan?.monthlyPriceUsd ?? 1,
                  fixedTzs: 2000,
                })
              }
              className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors tabular-nums"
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
                      'SELVIX AI Multi-Agent Builder & Auto-Fix',
                      'Custom domain & Universal Web Bundle (.zip)',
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
              className="w-full py-2.5 px-4 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors tabular-nums"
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
                      'Watermark-free custom domains & portable ZIP exports',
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
              className="w-full py-2.5 px-4 rounded-xl bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-orange-600 dark:hover:bg-orange-500 dark:hover:text-white text-xs font-semibold transition-colors tabular-nums"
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
                      'Unlimited custom domains + Universal Web Bundles (.zip)',
                      'Multi-Agent priority inference routing',
                      'Multi-host ready exports (VPS, Netlify, Vercel, cPanel)',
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
                  title: `${whiteLabelPlan?.name || 'White-Label'} Plan — ${(
                    whiteLabelPlan?.defaultMonthlyCredits ?? 1500
                  ).toLocaleString()} credits/mo`,
                  planTier: 'White-Label',
                  monthlyCreditsLimit: whiteLabelPlan?.defaultMonthlyCredits ?? 1500,
                  addTopUpCredits: 0,
                  amountUsd: getPrice(whiteLabelPlan?.monthlyPriceUsd ?? 79),
                })
              }
              className="w-full py-2.5 px-4 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors tabular-nums"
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
              <div className="flex items-baseline gap-1 tabular-nums">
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
                      'Custom invoicing (TZS, KES, UGX, USD, EUR)',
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

        {/* Buy Extra Credits (Preset Packs + Custom Stepper) */}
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
                Purchase one-time credits anytime — priced automatically in {activeCountryOption.currency}.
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
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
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
              <div className="font-semibold text-slate-900 dark:text-white">Country-Aware Checkout</div>
              <div className="mt-0.5">
                {activeGatewaysCount > 0
                  ? `${activeGatewaysCount} gateway(s) active for ${activeCountryOption.name} (${activeCountryOption.currency}).`
                  : `Payment gateways are matched automatically per billing country.`}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Full-Screen Country-Aware Checkout View */}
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
                  Total: {formatDisplayPrice(checkoutNotice.amountUsd, checkoutNotice.fixedTzs)} ·{' '}
                  {activeCountryOption.flag} {activeCountryOption.name}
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
              <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1222] p-6 sm:p-8 space-y-6">
                {/* Summary Header + Country Override inside Checkout */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-white/10">
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                      Selvix Smart Payment Checkout
                    </div>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                      {checkoutNotice.title}
                    </h3>
                    <div className="inline-flex items-center gap-2 pt-1">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Country:
                      </span>
                      <select
                        aria-label="Checkout Country"
                        value={activeCountryOption.code}
                        onChange={(e) => handleCountryChange(e.target.value)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                      >
                        {countryListOptions.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.flag} {c.name} ({c.currency})
                          </option>
                        ))}
                      </select>
                      <span className="text-[11px] text-slate-400">
                        {paymentMethods?.detectionSource === 'manual'
                          ? 'Manual'
                          : 'IP detected'}
                      </span>
                    </div>
                  </div>
                  <div className="text-left sm:text-right tabular-nums">
                    <div className="text-2xl font-bold text-slate-900 dark:text-white">
                      {formatDisplayPrice(checkoutNotice.amountUsd, checkoutNotice.fixedTzs)}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {checkoutNotice.amountUsd > 0
                        ? `$${checkoutNotice.amountUsd} USD equiv.`
                        : 'Free tier'}
                    </div>
                  </div>
                </div>

                {checkoutError && (
                  <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3.5 flex items-center gap-2.5 text-xs text-red-700 dark:text-red-300">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{checkoutError}</span>
                  </div>
                )}

                {checkoutResult ? (
                  checkoutResult.status === 'completed' ? (
                    <div className="rounded-2xl border border-blue-200 bg-white overflow-hidden shadow-sm">
                      <div className="bg-gradient-to-r from-[#0B57D0] to-[#1D4ED8] px-6 py-5 text-white flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-xs">
                            <BrandMarkSvg id="payment-receipt-logo" className="w-7 h-7" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-base font-bold tracking-tight truncate">
                              Selvix AI Builder
                            </div>
                            <div className="text-xs text-blue-100">
                              Payment Receipt
                            </div>
                          </div>
                        </div>
                        <span className="px-3 py-1 rounded-full bg-white/20 border border-white/30 text-[11px] font-bold uppercase tracking-wider shrink-0">
                          Paid
                        </span>
                      </div>

                      <div className="p-6 space-y-5 text-slate-900">
                        <div className="text-center space-y-1.5">
                          <div className="text-[11px] font-bold uppercase tracking-widest text-[#0B57D0]">
                            Payment Received
                          </div>
                          <div className="text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                            {checkoutResult.currencyPaid || activeCountryOption.currency}{' '}
                            {(checkoutResult.amountPaid ?? computeCheckoutAmount(checkoutNotice.amountUsd, checkoutNotice.fixedTzs)).toLocaleString()}
                          </div>
                          <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                            {checkoutResult.message}
                          </p>
                        </div>

                        <div className="rounded-xl border border-blue-100 overflow-hidden text-xs">
                          <div className="flex items-center justify-between px-4 py-2.5 bg-blue-50/70 border-b border-blue-100">
                            <span className="text-slate-600">Date &amp; Time</span>
                            <span className="font-semibold text-slate-900 tabular-nums">
                              {new Date(checkoutResult.paidAt || Date.now()).toLocaleString('en-GB', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                              })}
                            </span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 bg-white border-b border-blue-100">
                            <span className="text-slate-600">Plan Activated</span>
                            <span className="font-semibold text-slate-900">{checkoutNotice.planTier}</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 bg-blue-50/40 border-b border-blue-100">
                            <span className="text-slate-600">Credits Added</span>
                            <span className="font-semibold text-[#0B57D0]">
                              +{(checkoutNotice.addTopUpCredits > 0 ? checkoutNotice.addTopUpCredits : checkoutNotice.monthlyCreditsLimit).toLocaleString()} AI credits
                            </span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 bg-white border-b border-blue-100">
                            <span className="text-slate-600">Payment Method</span>
                            <span className="font-semibold text-slate-900">
                              Selcom Pay · Mobile Money
                              {checkoutResult.providerChannel ? ` (${checkoutResult.providerChannel})` : ''}
                            </span>
                          </div>
                          {checkoutResult.phoneNumber && (
                            <div className="flex items-center justify-between px-4 py-2.5 bg-blue-50/40 border-b border-blue-100">
                              <span className="text-slate-600">Phone Number</span>
                              <span className="font-mono font-semibold text-slate-900">{checkoutResult.phoneNumber}</span>
                            </div>
                          )}
                          <div className="flex items-center justify-between px-4 py-2.5 bg-white border-b border-blue-100 gap-3">
                            <span className="text-slate-600 shrink-0">Transaction ID</span>
                            <span className="font-mono font-semibold text-slate-900 truncate">{checkoutResult.reference}</span>
                          </div>
                          {checkoutResult.orderId && (
                            <div className="flex items-center justify-between px-4 py-2.5 bg-blue-50/40 border-b border-blue-100 gap-3">
                              <span className="text-slate-600 shrink-0">Order ID</span>
                              <span className="font-mono font-semibold text-slate-900 truncate">{checkoutResult.orderId}</span>
                            </div>
                          )}
                          {checkoutResult.providerReference && (
                            <div className="flex items-center justify-between px-4 py-2.5 bg-white gap-3">
                              <span className="text-slate-600 shrink-0">Selcom Reference</span>
                              <span className="font-mono font-semibold text-slate-900 truncate">{checkoutResult.providerReference}</span>
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-4 text-center space-y-1">
                          <div className="text-xs font-bold text-[#1E3A8A]">
                            Thank you for choosing Selvix AI Builder
                          </div>
                          <div className="text-[11px] text-blue-900/80 leading-relaxed">
                            Asante kwa kuchagua huduma zetu.
                            {checkoutResult.customerEmail
                              ? ` A copy of this receipt has been emailed to ${checkoutResult.customerEmail}.`
                              : ''}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`rounded-2xl border p-6 space-y-4 ${
                        checkoutResult.status === 'failed'
                          ? 'border-red-200 bg-red-50/80 text-red-900'
                          : 'border-blue-200 bg-white text-slate-900 shadow-xs'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {checkoutResult.status === 'failed' ? (
                            <div className="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                              <AlertCircle className="w-5 h-5" />
                            </div>
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-[#0B57D0] flex items-center justify-center shrink-0">
                              <Loader2 className="w-5 h-5 animate-spin" />
                            </div>
                          )}
                          <div>
                            <div className="text-sm font-bold">
                              {checkoutResult.status === 'failed'
                                ? 'Payment Not Completed'
                                : 'Confirm Payment on Your Phone'}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {checkoutResult.status === 'failed'
                                ? 'You can start a new payment attempt below.'
                                : 'Selcom Pay · Mobile Money USSD prompt sent'}
                            </div>
                          </div>
                        </div>
                        {checkoutResult.providerStatus && (
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#0B57D0] text-[10px] font-mono font-bold uppercase shrink-0">
                            {checkoutResult.providerStatus}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed">
                        {checkoutResult.message}
                      </p>

                      <div className="rounded-xl bg-blue-50/60 border border-blue-100 px-4 py-3 flex flex-wrap gap-x-6 gap-y-1.5 text-[11px] font-mono text-slate-700">
                        <span>
                          Transaction ID: <strong className="text-slate-900">{checkoutResult.reference}</strong>
                        </span>
                        {checkoutResult.orderId && (
                          <span>
                            Order ID: <strong className="text-slate-900">{checkoutResult.orderId}</strong>
                          </span>
                        )}
                      </div>

                      {statusCheckNote && (
                        <div className="flex items-center gap-2 text-xs text-[#0B57D0] font-medium">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>{statusCheckNote}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {checkoutResult.provider === 'palmpesa' &&
                          checkoutResult.orderId &&
                          checkoutResult.status === 'pending' && (
                            <button
                              type="button"
                              disabled={checkingPalmPesaStatus}
                              onClick={handleCheckPalmPesaStatus}
                              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold"
                            >
                              {checkingPalmPesaStatus ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <RefreshCw className="w-4 h-4" />
                              )}
                              <span>
                                {checkingPalmPesaStatus ? 'Checking...' : 'Refresh Status'}
                              </span>
                            </button>
                          )}

                        {checkoutResult.status === 'failed' && (
                          <button
                            type="button"
                            onClick={() => {
                              setCheckoutResult(null);
                              setCheckoutError(null);
                              setStatusCheckNote(null);
                            }}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-700 text-white text-xs font-semibold"
                          >
                            <span>Try New Payment</span>
                          </button>
                        )}

                        {checkoutResult.checkoutUrl && (
                          <a
                            href={checkoutResult.checkoutUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-700 text-white text-xs font-semibold"
                          >
                            <CreditCard className="w-4 h-4" />
                            <span>Open Secure Payment Checkout</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        {checkoutResult.whatsappUrl && (
                          <a
                            href={checkoutResult.whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>Continue via WhatsApp</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  )
                ) : checkoutNotice.amountUsd > 0 ? (
                  loadingMethods ? (
                    <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-5 h-5 animate-spin text-[#0B57D0]" />
                      <span>Loading configured payment gateways for {activeCountryOption.name}...</span>
                    </div>
                  ) : methodsError ? (
                    <div className="rounded-xl border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/30 p-5 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-bold text-red-800 dark:text-red-300">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>Unable to Load Payment Gateways</span>
                      </div>
                      <p className="text-xs text-red-700 dark:text-red-200/90 leading-relaxed">
                        {methodsError}
                      </p>
                      <button
                        type="button"
                        onClick={() => loadPaymentMethods(selectedCountryCode || undefined)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </button>
                    </div>
                  ) : !hasAnyPaymentOption ? (
                    <div className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-5 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>No Active Payment Gateways Configured for {activeCountryOption.name}</span>
                      </div>
                      <p className="text-xs text-amber-700 dark:text-amber-200/90 leading-relaxed">
                        No payment provider is currently active for{' '}
                        <strong>{activeCountryOption.name}</strong>. You can switch your country above to see available regions or contact platform support for assistance.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {/* Method Category Tabs (Only shown for methods genuinely supported & configured) */}
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Available Payment Methods in {activeCountryOption.name}
                        </label>
                        <div className="grid sm:grid-cols-3 gap-2.5">
                          {hasMobileMoneyOption && (
                            <button
                              type="button"
                              onClick={() => setActiveMethodCategory('mobile_money')}
                              className={`p-3 rounded-xl border text-left transition-colors ${
                                activeMethodCategory === 'mobile_money'
                                  ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-500/15'
                                  : 'border-slate-200 dark:border-white/15 hover:border-orange-400/60'
                              }`}
                            >
                              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                                <Smartphone className="w-4 h-4 text-orange-500" />
                                <span>Mobile Money</span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                {availableMobileNetworks.join(', ')}
                              </div>
                            </button>
                          )}

                          {hasCardOption && (
                            <button
                              type="button"
                              onClick={() => setActiveMethodCategory('card')}
                              className={`p-3 rounded-xl border text-left transition-colors ${
                                activeMethodCategory === 'card'
                                  ? 'border-[#0B57D0] bg-blue-50/70 dark:bg-[#0B57D0]/15'
                                  : 'border-slate-200 dark:border-white/15 hover:border-[#0B57D0]/60'
                              }`}
                            >
                              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                                <CreditCard className="w-4 h-4 text-[#0B57D0] dark:text-[#60A5FA]" />
                                <span>Card / Online Payment</span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                {cardGateways.map((g) => g.label).join(', ')}
                              </div>
                            </button>
                          )}

                          {hasWhatsappOption && (
                            <button
                              type="button"
                              onClick={() => setActiveMethodCategory('whatsapp')}
                              className={`p-3 rounded-xl border text-left transition-colors ${
                                activeMethodCategory === 'whatsapp'
                                  ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-500/15'
                                  : 'border-slate-200 dark:border-white/15 hover:border-emerald-500/60'
                              }`}
                            >
                              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                                <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                <span>WhatsApp Order</span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                Manual merchant verification
                              </div>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Dynamic Method Inputs */}
                      {activeMethodCategory === 'mobile_money' && hasMobileMoneyOption && (
                        <div className="space-y-4">
                          <div className="grid sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                                Mobile Money Network
                              </label>
                              <select
                                value={mobileNetwork}
                                onChange={(e) => setMobileNetwork(e.target.value)}
                                className="w-full px-3 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                              >
                                {availableMobileNetworks.map((net) => (
                                  <option key={net} value={net}>
                                    {net}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                                Payment Provider
                              </label>
                              <select
                                value={selectedGatewayId}
                                onChange={(e) => setSelectedGatewayId(e.target.value)}
                                className="w-full px-3 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                              >
                                {mobileMoneyGateways.map((gw) => (
                                  <option key={gw.id} value={gw.id}>
                                    {gw.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                                Customer Full Name
                              </label>
                              <input
                                type="text"
                                value={customerNameInput}
                                onChange={(e) => setCustomerNameInput(e.target.value)}
                                placeholder="Full name for payment receipt"
                                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                                Customer Email
                              </label>
                              <input
                                type="email"
                                value={customerEmailInput}
                                onChange={(e) => setCustomerEmailInput(e.target.value)}
                                placeholder="you@example.com"
                                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                              Mobile Money Phone Number
                            </label>
                            <input
                              type="tel"
                              value={phoneInput}
                              onChange={(e) => setPhoneInput(e.target.value)}
                              placeholder={
                                activeCountryOption.code === 'KE'
                                  ? '+254 7XX XXX XXX'
                                  : activeCountryOption.code === 'UG'
                                  ? '+256 7XX XXX XXX'
                                  : '0712 345 678 or +255 712 345 678'
                              }
                              className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                            {selectedGatewayId === 'palmpesa' && (
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                Supports M-Pesa, Mixx by Yas, Airtel Money &amp; HaloPesa. You will receive a USSD PIN prompt on this number.
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {activeMethodCategory === 'card' && hasCardOption && (
                        <div className="space-y-3">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Select Configured Card Gateway
                          </label>
                          <div className="grid sm:grid-cols-2 gap-3">
                            {cardGateways.map((gw) => (
                              <button
                                key={gw.id}
                                type="button"
                                onClick={() => setSelectedGatewayId(gw.id)}
                                className={`p-3.5 rounded-xl border text-left transition-colors ${
                                  selectedGatewayId === gw.id
                                    ? 'border-[#0B57D0] bg-blue-50/70 dark:bg-[#0B57D0]/15'
                                    : 'border-slate-200 dark:border-white/15 hover:border-[#0B57D0]/50'
                                }`}
                              >
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                  {gw.label}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {gw.description}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {activeMethodCategory === 'whatsapp' && hasWhatsappOption && (
                        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                          <div className="font-bold">WhatsApp Assisted Payment Verification</div>
                          <p>
                            We will record a pending billing reference and open a WhatsApp order with merchant{' '}
                            <span className="font-mono font-semibold">
                              {paymentMethods?.whatsappMerchantPhone}
                            </span>
                            . Credits activate once confirmed.
                          </p>
                        </div>
                      )}
                    </div>
                  )
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
                  {hasWhatsappOption &&
                    checkoutNotice.amountUsd > 0 &&
                    !checkoutResult &&
                    activeMethodCategory !== 'whatsapp' && (
                      <button
                        type="button"
                        disabled={submittingCheckout}
                        onClick={() => executeCheckout('whatsapp')}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Order via WhatsApp</span>
                      </button>
                    )}

                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => setCheckoutNotice(null)}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {checkoutResult ? 'Close' : 'Cancel'}
                    </button>
                    {!checkoutResult && (
                      <button
                        type="button"
                        disabled={
                          submittingCheckout ||
                          (checkoutNotice.amountUsd > 0 && (!hasAnyPaymentOption || loadingMethods))
                        }
                        onClick={() => executeCheckout()}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold transition-colors tabular-nums"
                      >
                        {submittingCheckout ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CreditCard className="w-4 h-4" />
                        )}
                        <span>
                          {checkoutNotice.amountUsd === 0
                            ? 'Switch to Free'
                            : `Continue · ${formatDisplayPrice(
                                checkoutNotice.amountUsd,
                                checkoutNotice.fixedTzs
                              )}`}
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
