export interface SupportedLanguage {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  country: string;
  dir?: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  { code: 'af', name: 'Afrikaans', nativeName: 'Afrikaans', flag: '🇿🇦', country: 'South Africa' },
  { code: 'sq', name: 'Albanian', nativeName: 'Shqip', flag: '🇦🇱', country: 'Albania' },
  { code: 'am', name: 'Amharic', nativeName: 'አማርኛ', flag: '🇪🇹', country: 'Ethiopia' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦', country: 'Saudi Arabia', dir: 'rtl' },
  { code: 'hy', name: 'Armenian', nativeName: 'Հայերեն', flag: '🇦🇲', country: 'Armenia' },
  { code: 'az', name: 'Azerbaijani', nativeName: 'Azərbaycanca', flag: '🇦🇿', country: 'Azerbaijan' },
  { code: 'eu', name: 'Basque', nativeName: 'Euskara', flag: '🇪🇸', country: 'Spain' },
  { code: 'be', name: 'Belarusian', nativeName: 'Беларуская', flag: '🇧🇾', country: 'Belarus' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', flag: '🇧🇩', country: 'Bangladesh' },
  { code: 'bs', name: 'Bosnian', nativeName: 'Bosanski', flag: '🇧🇦', country: 'Bosnia & Herzegovina' },
  { code: 'bg', name: 'Bulgarian', nativeName: 'Български', flag: '🇧🇬', country: 'Bulgaria' },
  { code: 'my', name: 'Burmese', nativeName: 'မြန်မာဘာသာ', flag: '🇲🇲', country: 'Myanmar' },
  { code: 'ca', name: 'Catalan', nativeName: 'Català', flag: '🇪🇸', country: 'Spain' },
  { code: 'zh', name: 'Chinese', nativeName: '中文', flag: '🇨🇳', country: 'China' },
  { code: 'hr', name: 'Croatian', nativeName: 'Hrvatski', flag: '🇭🇷', country: 'Croatia' },
  { code: 'cs', name: 'Czech', nativeName: 'Čeština', flag: '🇨🇿', country: 'Czechia' },
  { code: 'da', name: 'Danish', nativeName: 'Dansk', flag: '🇩🇰', country: 'Denmark' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', flag: '🇳🇱', country: 'Netherlands' },
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇺🇸', country: 'United States' },
  { code: 'et', name: 'Estonian', nativeName: 'Eesti', flag: '🇪🇪', country: 'Estonia' },
  { code: 'fil', name: 'Filipino', nativeName: 'Filipino', flag: '🇵🇭', country: 'Philippines' },
  { code: 'fi', name: 'Finnish', nativeName: 'Suomi', flag: '🇫🇮', country: 'Finland' },
  { code: 'fr', name: 'French', nativeName: 'Français', flag: '🇫🇷', country: 'France' },
  { code: 'ka', name: 'Georgian', nativeName: 'ქართული', flag: '🇬🇪', country: 'Georgia' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', flag: '🇩🇪', country: 'Germany' },
  { code: 'el', name: 'Greek', nativeName: 'Ελληνικά', flag: '🇬🇷', country: 'Greece' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', flag: '🇮🇳', country: 'India' },
  { code: 'ha', name: 'Hausa', nativeName: 'Hausa', flag: '🇳🇬', country: 'Nigeria' },
  { code: 'he', name: 'Hebrew', nativeName: 'עברית', flag: '🇮🇱', country: 'Israel', dir: 'rtl' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳', country: 'India' },
  { code: 'hu', name: 'Hungarian', nativeName: 'Magyar', flag: '🇭🇺', country: 'Hungary' },
  { code: 'is', name: 'Icelandic', nativeName: 'Íslenska', flag: '🇮🇸', country: 'Iceland' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', flag: '🇮🇩', country: 'Indonesia' },
  { code: 'ga', name: 'Irish', nativeName: 'Gaeilge', flag: '🇮🇪', country: 'Ireland' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', flag: '🇮🇹', country: 'Italy' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵', country: 'Japan' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', flag: '🇮🇳', country: 'India' },
  { code: 'kk', name: 'Kazakh', nativeName: 'Қазақша', flag: '🇰🇿', country: 'Kazakhstan' },
  { code: 'km', name: 'Khmer', nativeName: 'ខ្មែរ', flag: '🇰🇭', country: 'Cambodia' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', flag: '🇰🇷', country: 'South Korea' },
  { code: 'ku', name: 'Kurdish', nativeName: 'Kurdî', flag: '🇮🇶', country: 'Iraq', dir: 'rtl' },
  { code: 'lo', name: 'Lao', nativeName: 'ລາວ', flag: '🇱🇦', country: 'Laos' },
  { code: 'lv', name: 'Latvian', nativeName: 'Latviešu', flag: '🇱🇻', country: 'Latvia' },
  { code: 'lt', name: 'Lithuanian', nativeName: 'Lietuvių', flag: '🇱🇹', country: 'Lithuania' },
  { code: 'mk', name: 'Macedonian', nativeName: 'Македонски', flag: '🇲🇰', country: 'North Macedonia' },
  { code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu', flag: '🇲🇾', country: 'Malaysia' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', flag: '🇮🇳', country: 'India' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', flag: '🇮🇳', country: 'India' },
  { code: 'mn', name: 'Mongolian', nativeName: 'Монгол', flag: '🇲🇳', country: 'Mongolia' },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', flag: '🇳🇵', country: 'Nepal' },
  { code: 'no', name: 'Norwegian', nativeName: 'Norsk', flag: '🇳🇴', country: 'Norway' },
  { code: 'ps', name: 'Pashto', nativeName: 'پښتو', flag: '🇦🇫', country: 'Afghanistan', dir: 'rtl' },
  { code: 'fa', name: 'Persian', nativeName: 'فارسی', flag: '🇮🇷', country: 'Iran', dir: 'rtl' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', flag: '🇵🇱', country: 'Poland' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', flag: '🇵🇹', country: 'Portugal' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', flag: '🇮🇳', country: 'India' },
  { code: 'ro', name: 'Romanian', nativeName: 'Română', flag: '🇷🇴', country: 'Romania' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', flag: '🇷🇺', country: 'Russia' },
  { code: 'sr', name: 'Serbian', nativeName: 'Српски', flag: '🇷🇸', country: 'Serbia' },
  { code: 'si', name: 'Sinhala', nativeName: 'සිංහල', flag: '🇱🇰', country: 'Sri Lanka' },
  { code: 'sk', name: 'Slovak', nativeName: 'Slovenčina', flag: '🇸🇰', country: 'Slovakia' },
  { code: 'sl', name: 'Slovenian', nativeName: 'Slovenščina', flag: '🇸🇮', country: 'Slovenia' },
  { code: 'so', name: 'Somali', nativeName: 'Soomaali', flag: '🇸🇴', country: 'Somalia' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', flag: '🇪🇸', country: 'Spain' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', flag: '🇹🇿', country: 'Tanzania' },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska', flag: '🇸🇪', country: 'Sweden' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳', country: 'India' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', flag: '🇮🇳', country: 'India' },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', flag: '🇹🇭', country: 'Thailand' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', flag: '🇹🇷', country: 'Turkey' },
  { code: 'uk', name: 'Ukrainian', nativeName: 'Українська', flag: '🇺🇦', country: 'Ukraine' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', flag: '🇵🇰', country: 'Pakistan', dir: 'rtl' },
  { code: 'uz', name: 'Uzbek', nativeName: 'Oʻzbekcha', flag: '🇺🇿', country: 'Uzbekistan' },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', flag: '🇻🇳', country: 'Vietnam' },
  { code: 'cy', name: 'Welsh', nativeName: 'Cymraeg', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', country: 'Wales' },
  { code: 'yo', name: 'Yoruba', nativeName: 'Yorùbá', flag: '🇳🇬', country: 'Nigeria' },
  { code: 'zu', name: 'Zulu', nativeName: 'isiZulu', flag: '🇿🇦', country: 'South Africa' },
];

const LANGUAGE_MAP = new Map(SUPPORTED_LANGUAGES.map((l) => [l.code, l]));

export const POPULAR_LANGUAGE_CODES = ['en', 'sw', 'fr', 'ar', 'es', 'pt', 'zh', 'hi'];

export function getLanguageMeta(code?: string | null): SupportedLanguage {
  if (code && LANGUAGE_MAP.has(code)) {
    return LANGUAGE_MAP.get(code)!;
  }
  return LANGUAGE_MAP.get('en')!;
}

export function isSupportedLanguageCode(code?: string | null): code is string {
  return Boolean(code && LANGUAGE_MAP.has(code));
}
