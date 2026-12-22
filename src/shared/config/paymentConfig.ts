import type {
  GatewayCapabilityConfig,
  PaymentCountryOption,
  PaymentGatewayId,
} from '../types/models.ts';

export const GATEWAY_METADATA: Record<
  PaymentGatewayId,
  { id: PaymentGatewayId; label: string; description: string }
> = {
  palmpesa: {
    id: 'palmpesa',
    label: 'Selcom Pay',
    description: 'Tanzania Mobile Money (M-Pesa, Mixx by Yas, Airtel Money, HaloPesa) automatic USSD push',
  },
  azampay: {
    id: 'azampay',
    label: 'AzamPay',
    description: 'Tanzania Mobile Money (M-Pesa, Mixx by Yas, Airtel Money, HaloPesa) & local cards',
  },
  selcom: {
    id: 'selcom',
    label: 'Selcom Direct (Legacy)',
    description: 'Legacy direct Selcom API (optional — keep off while Selcom Pay Mobile Money is active)',
  },
  flutterwave: {
    id: 'flutterwave',
    label: 'Flutterwave',
    description: 'East & Pan-African Mobile Money and International Cards',
  },
  stripe: {
    id: 'stripe',
    label: 'Stripe',
    description: 'Global Visa, Mastercard, Apple Pay & Google Pay card processing',
  },
  paypal: {
    id: 'paypal',
    label: 'PayPal',
    description: 'PayPal Wallet & international debit/credit card checkout',
  },
};

export const DEFAULT_GATEWAY_RULES: Record<PaymentGatewayId, GatewayCapabilityConfig> = {
  palmpesa: {
    enabled: true,
    supportedCountries: ['TZ'],
    supportsMobileMoney: true,
    supportsCard: false,
  },
  azampay: {
    enabled: false,
    supportedCountries: ['TZ'],
    supportsMobileMoney: true,
    supportsCard: true,
  },
  selcom: {
    enabled: false,
    supportedCountries: ['TZ'],
    supportsMobileMoney: true,
    supportsCard: true,
  },
  flutterwave: {
    enabled: false,
    supportedCountries: ['TZ', 'KE', 'UG', 'RW', 'NG', 'GH', 'ZA'],
    supportsMobileMoney: true,
    supportsCard: true,
  },
  stripe: {
    enabled: false,
    supportedCountries: ['*'],
    supportsMobileMoney: false,
    supportsCard: true,
  },
  paypal: {
    enabled: false,
    supportedCountries: ['*'],
    supportsMobileMoney: false,
    supportsCard: true,
  },
};

export const SUPPORTED_PAYMENT_COUNTRIES: PaymentCountryOption[] = [
  { code: 'TZ', name: 'Tanzania', flag: '🇹🇿', currency: 'TZS', usdRate: 2650, region: 'east_africa' },
  { code: 'KE', name: 'Kenya', flag: '🇰🇪', currency: 'KES', usdRate: 130, region: 'east_africa' },
  { code: 'UG', name: 'Uganda', flag: '🇺🇬', currency: 'UGX', usdRate: 3700, region: 'east_africa' },
  { code: 'RW', name: 'Rwanda', flag: '🇷🇼', currency: 'USD', usdRate: 1, region: 'east_africa' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬', currency: 'USD', usdRate: 1, region: 'africa' },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭', currency: 'USD', usdRate: 1, region: 'africa' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦', currency: 'USD', usdRate: 1, region: 'africa' },
  { code: 'US', name: 'United States', flag: '🇺🇸', currency: 'USD', usdRate: 1, region: 'international' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', currency: 'USD', usdRate: 1, region: 'international' },
  { code: 'DE', name: 'Europe (Eurozone)', flag: '🇪🇺', currency: 'EUR', usdRate: 0.92, region: 'international' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', currency: 'USD', usdRate: 1, region: 'international' },
  { code: 'AE', name: 'United Arab Emirates', flag: '🇦🇪', currency: 'USD', usdRate: 1, region: 'international' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺', currency: 'USD', usdRate: 1, region: 'international' },
  { code: 'IN', name: 'India', flag: '🇮🇳', currency: 'USD', usdRate: 1, region: 'international' },
  { code: 'GLOBAL', name: 'Other / International', flag: '🌍', currency: 'USD', usdRate: 1, region: 'international' },
];

export const COUNTRY_MOBILE_NETWORKS: Record<string, string[]> = {
  TZ: ['M-Pesa', 'Mixx by Yas', 'Airtel Money', 'HaloPesa'],
  KE: ['M-Pesa Kenya', 'Airtel Money Kenya'],
  UG: ['MTN Mobile Money', 'Airtel Money Uganda'],
  RW: ['MTN MoMo Rwanda', 'Airtel Money Rwanda'],
  NG: ['Bank Transfer / USSD', 'Opay / PalmPay'],
  GH: ['MTN MoMo Ghana', 'Telecel Cash'],
};

const EUROPEAN_CODES = new Set([
  'AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT',
  'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK',
]);

export function normalizeCountryCode(raw?: string | null): string {
  const cleaned = (raw ?? '').trim().toUpperCase();
  if (!cleaned) return 'TZ';
  if (cleaned === 'GLOBAL' || cleaned === 'INTL') return 'GLOBAL';
  if (/^[A-Z]{2}$/.test(cleaned)) return cleaned;
  return 'TZ';
}

export function resolveCountryOption(rawCode?: string | null): PaymentCountryOption {
  const code = normalizeCountryCode(rawCode);
  const matched = SUPPORTED_PAYMENT_COUNTRIES.find((c) => c.code === code);
  if (matched) return matched;
  if (EUROPEAN_CODES.has(code)) {
    return {
      code,
      name: `${code} (Europe)`,
      flag: '🇪🇺',
      currency: 'EUR',
      usdRate: 0.92,
      region: 'international',
    };
  }
  return {
    code,
    name: code === 'GLOBAL' ? 'International' : code,
    flag: '🌍',
    currency: 'USD',
    usdRate: 1,
    region: 'international',
  };
}

export function parseSupportedCountriesList(raw: unknown, fallback: string[]): string[] {
  if (Array.isArray(raw)) {
    const items = raw
      .map((entry) => String(entry).trim().toUpperCase())
      .filter((entry) => entry === '*' || /^[A-Z]{2}$/.test(entry));
    return items.length > 0 ? Array.from(new Set(items)) : fallback;
  }
  if (typeof raw === 'string') {
    const items = raw
      .split(/[,\s]+/)
      .map((entry) => entry.trim().toUpperCase())
      .filter((entry) => entry === '*' || /^[A-Z]{2}$/.test(entry));
    return items.length > 0 ? Array.from(new Set(items)) : fallback;
  }
  return fallback;
}

export function gatewaySupportsCountry(supportedCountries: string[], countryCode: string): boolean {
  const normalizedCountry = normalizeCountryCode(countryCode);
  return supportedCountries.some((entry) => {
    const token = entry.trim().toUpperCase();
    return token === '*' || token === normalizedCountry;
  });
}

export function convertUsdToCountryAmount(usdAmount: number, country: PaymentCountryOption): number {
  if (usdAmount <= 0) return 0;
  if (country.currency === 'TZS') {
    // Preserve clean Pay-As-You-Go starter pricing (TZS 2,000 for $1) and round standard plans neatly
    if (usdAmount === 1) return 2000;
    return Math.round((usdAmount * country.usdRate) / 500) * 500;
  }
  if (country.currency === 'KES') {
    return Math.round((usdAmount * country.usdRate) / 10) * 10;
  }
  if (country.currency === 'UGX') {
    return Math.round((usdAmount * country.usdRate) / 500) * 500;
  }
  if (country.currency === 'EUR') {
    return Math.max(1, Math.round(usdAmount * country.usdRate));
  }
  return Math.round(usdAmount);
}

export function formatCurrencyAmount(amount: number, currency: PaymentCountryOption['currency']): string {
  if (currency === 'USD') return `$${amount.toLocaleString()}`;
  if (currency === 'EUR') return `€${amount.toLocaleString()}`;
  return `${currency} ${amount.toLocaleString()}`;
}

/**
 * Normalizes Tanzanian mobile-money phone numbers into PalmPesa's required format:
 * `2556XXXXXXXX` or `2557XXXXXXXX`.
 */
export function normalizeTanzaniaPhone(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;

  let normalized = '';
  if (digits.startsWith('255') && digits.length === 12) {
    normalized = digits;
  } else if (digits.startsWith('0') && digits.length === 10) {
    normalized = `255${digits.slice(1)}`;
  } else if (digits.length === 9 && (digits.startsWith('6') || digits.startsWith('7'))) {
    normalized = `255${digits}`;
  } else if (digits.startsWith('00255') && digits.length === 14) {
    normalized = digits.slice(2);
  } else {
    return null;
  }

  return /^255[67]\d{8}$/.test(normalized) ? normalized : null;
}
