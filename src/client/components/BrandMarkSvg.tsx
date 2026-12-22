import React, { useEffect, useState } from 'react';

interface BrandMarkSvgProps {
  id: string;
  name?: string;
  logoUrl?: string | null;
  brandColor?: string;
  className?: string;
  size?: number;
}

function normalizeKey(id: string): string {
  return id.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
}

export const BrandMarkSvg: React.FC<BrandMarkSvgProps> = ({
  id,
  name = '',
  logoUrl,
  brandColor = '#0B57D0',
  className = '',
  size = 22,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);
  const key = normalizeKey(id);

  if (logoUrl && logoUrl.trim() && !imgFailed) {
    return (
      <img
        src={logoUrl}
        alt={name || id}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`object-contain rounded-md shrink-0 ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  switch (key) {
    case 'palmpesa':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="6" fill="#0F766E" />
          <path d="M8 7h5a3.5 3.5 0 0 1 0 7H10.5V17H8V7Zm2.5 2.4v2.2H13a1.1 1.1 0 0 0 0-2.2h-2.5Z" fill="#FFFFFF" />
          <circle cx="16.2" cy="16.2" r="2" fill="#F59E0B" />
        </svg>
      );

    case 'gmail':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path fill="#EA4335" d="M2 6.8V18a2 2 0 0 0 2 2h2V11.2L12 15.6l6-4.4V20h2a2 2 0 0 0 2-2V6.8l-10 7.3L2 6.8Z" />
          <path fill="#FBBC05" d="M18 11.2V20h2a2 2 0 0 0 2-2V6.8l-4 2.9Z" opacity="0.9" />
          <path fill="#34A853" d="M18 20h2a2 2 0 0 0 2-2V11.2l-4 3V20Z" />
          <path fill="#4285F4" d="M2 6.8V18a2 2 0 0 0 2 2h2V11.2l-4-4.4Z" />
          <path fill="#C5221F" d="M22 6.8a2 2 0 0 0-3.2-1.6L12 10.2 5.2 5.2A2 2 0 0 0 2 6.8l10 7.3 10-7.3Z" />
        </svg>
      );

    case 'google_drive':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path fill="#0066DA" d="M7.7 14.5 4.2 20.5h15.6l3.5-6H7.7Z" />
          <path fill="#00AC47" d="M8.8 3.5 1.8 15.6l3.5 4.9 7-12.1L8.8 3.5Z" />
          <path fill="#FFBA00" d="M15.2 3.5H8.8l6.9 12h6.5L15.2 3.5Z" />
        </svg>
      );

    case 'google_sheets':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="4" y="2" width="16" height="20" rx="2.5" fill="#0F9D58" />
          <path fill="#87CEAC" d="M15 2l5 5h-5V2Z" />
          <rect x="7" y="10" width="10" height="7" rx="1" fill="none" stroke="#FFFFFF" strokeWidth="1.4" />
          <path stroke="#FFFFFF" strokeWidth="1.3" d="M7 13.5h10M12 10v7" />
        </svg>
      );

    case 'google_calendar':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3" fill="#4285F4" />
          <rect x="6" y="7" width="12" height="11" rx="1.5" fill="#FFFFFF" />
          <path fill="#EA4335" d="M16 18l5-5v5h-5Z" />
          <text
            x="12"
            y="15.4"
            textAnchor="middle"
            fontSize="7.2"
            fontWeight="800"
            fill="#1967D2"
            fontFamily="sans-serif"
          >
            31
          </text>
        </svg>
      );

    case 'google_search_console':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="4" y="12" width="4" height="8" rx="1.2" fill="#34A853" />
          <rect x="10" y="8" width="4" height="12" rx="1.2" fill="#4285F4" />
          <rect x="16" y="4" width="4" height="16" rx="1.2" fill="#1967D2" />
          <circle cx="8" cy="9" r="3.4" fill="#FBBC05" />
          <path stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" d="M10.4 11.4 13 14" />
        </svg>
      );

    case 'google_ads':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path d="M4.5 18.2 11 5.6a2.3 2.3 0 0 1 4.1 2.1L8.6 20.3a2.3 2.3 0 0 1-4.1-2.1Z" fill="#FBBC05" />
          <path d="M19.5 18.2 13 5.6a2.3 2.3 0 0 0-4.1 2.1l6.5 12.6a2.3 2.3 0 0 0 4.1-2.1Z" fill="#4285F4" />
          <circle cx="6.5" cy="18.2" r="2.6" fill="#34A853" />
        </svg>
      );

    case 'google_analytics':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <circle cx="5.5" cy="17.5" r="2.5" fill="#F9AB00" />
          <rect x="10" y="10" width="4" height="10" rx="2" fill="#E37400" />
          <rect x="16" y="4" width="4" height="16" rx="2" fill="#F9AB00" />
        </svg>
      );

    case 'google_maps':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path
            d="M12 2.5A6.5 6.5 0 0 0 5.5 9c0 4.7 6.5 12.5 6.5 12.5S18.5 13.7 18.5 9A6.5 6.5 0 0 0 12 2.5Z"
            fill="#34A853"
          />
          <path d="M12 2.5a6.5 6.5 0 0 0-6.5 6.5c0 1.4.4 2.8 1.2 4.1L12 9V2.5Z" fill="#EA4335" />
          <path d="M12 2.5v6.5l5.3 4.1c.8-1.3 1.2-2.7 1.2-4.1A6.5 6.5 0 0 0 12 2.5Z" fill="#4285F4" />
          <circle cx="12" cy="9" r="2.6" fill="#FFFFFF" />
        </svg>
      );

    case 'google':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.6Z" />
          <path fill="#34A853" d="M12 22c2.8 0 5.1-.9 6.8-2.5l-3.3-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.8v2.7A10 10 0 0 0 12 22Z" />
          <path fill="#FBBC05" d="M6.2 13.6a6 6 0 0 1 0-3.2V7.7H2.8a10 10 0 0 0 0 8.6l3.4-2.7Z" />
          <path fill="#EA4335" d="M12 6.1c1.5 0 2.9.5 4 1.6l3-3A10 10 0 0 0 2.8 7.7l3.4 2.7C7 7.9 9.3 6.1 12 6.1Z" />
        </svg>
      );

    case 'resend':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#0F172A" />
          <path
            d="M8 7.5h5.2a3.3 3.3 0 0 1 0 6.6H8V7.5Zm4 6.6 4.2 3.4"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      );

    case 'elevenlabs':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#111827" />
          <rect x="7.5" y="6.5" width="3" height="11" rx="0.8" fill="#FFFFFF" />
          <rect x="13.5" y="6.5" width="3" height="11" rx="0.8" fill="#FFFFFF" />
        </svg>
      );

    case 'firecrawl':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path
            fill="#F97316"
            d="M12.7 2.4c.5 3.1-1.3 5-2.6 6.5-1.1 1.2-1.9 2.3-1.9 3.9a4.6 4.6 0 0 0 9.1.7c.4-3-1.4-5.7-4.6-11.1Z"
          />
          <path
            fill="#FACC15"
            d="M12.2 11.4c-.9 1.2-1.5 2.1-1.5 3.3a2.4 2.4 0 0 0 4.7.5c.2-1.5-.8-2.7-3.2-3.8Z"
          />
        </svg>
      );

    case 'stripe':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#635BFF" />
          <path
            fill="#FFFFFF"
            d="M11.6 9.5c0-.7.6-1 1.5-1 1.3 0 2.9.4 4.1 1.1V6.3a10 10 0 0 0-4.1-.8c-3.3 0-5.5 1.7-5.5 4.4 0 4.3 5.9 3.6 5.9 5.5 0 .8-.7 1.1-1.7 1.1-1.5 0-3.4-.6-4.8-1.5v3.4c1.6.7 3.2 1 4.8 1 3.4 0 5.7-1.6 5.7-4.4 0-4.6-5.9-3.8-5.9-5.5Z"
          />
        </svg>
      );

    case 'azampay':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#0B57D0" />
          <path
            d="M7 16.5 12 6.5l5 10M9 13.5h6"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      );

    case 'snippe':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#0F172A" />
          <path
            d="M15.6 8.2c-.8-.9-2-1.3-3.5-1.3-2 0-3.3 1-3.3 2.4 0 1.4 1.1 2 2.9 2.4l1.3.3c1.2.3 1.7.6 1.7 1.2 0 .8-.9 1.3-2.3 1.3-1.4 0-2.5-.5-3.2-1.3l-1.5 1.3c1 1.2 2.6 1.9 4.7 1.9 2.4 0 4.3-1.1 4.3-3.2 0-1.6-1-2.5-3.1-3l-1.3-.3c-1.1-.2-1.5-.5-1.5-1 0-.5.6-.9 1.5-.9 1 0 1.8.3 2.3.8l1.2-1.1Z"
            fill="#38BDF8"
          />
        </svg>
      );

    case 'github':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path
            fill="#181717"
            className="dark:fill-white"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.86 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.56 2.35 1.11 2.92.85.09-.66.35-1.11.63-1.37-2.22-.26-4.55-1.14-4.55-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.7.12 2.5.34 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.81-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.6.69.49A10.24 10.24 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z"
          />
        </svg>
      );

    case 'slack':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path fill="#E01E5A" d="M6 14.5a2 2 0 1 1-2-2h2v2Zm1 0a2 2 0 0 1 4 0v5a2 2 0 1 1-4 0v-5Z" />
          <path fill="#36C5F0" d="M9.5 6a2 2 0 1 1 2-2v2h-2Zm0 1a2 2 0 0 1 0 4h-5a2 2 0 1 1 0-4h5Z" />
          <path fill="#2EB67D" d="M18 9.5a2 2 0 1 1 2 2h-2v-2Zm-1 0a2 2 0 0 1-4 0v-5a2 2 0 1 1 4 0v5Z" />
          <path fill="#ECB22E" d="M14.5 18a2 2 0 1 1-2 2v-2h2Zm0-1a2 2 0 0 1 0-4h5a2 2 0 1 1 0 4h-5Z" />
        </svg>
      );

    case 'ms_teams':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <circle cx="17.5" cy="7.5" r="2.2" fill="#7B83EB" />
          <circle cx="12" cy="6.5" r="2.7" fill="#5059C9" />
          <rect x="8.5" y="10" width="12.5" height="9" rx="2.2" fill="#5059C9" />
          <rect x="3" y="8" width="10.5" height="10.5" rx="2" fill="#4B53BC" />
          <path d="M5.8 11.2h5M8.3 11.2v5" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'ms_onedrive':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path
            fill="#0364B8"
            d="M10.5 7.5A5.2 5.2 0 0 1 19.6 10a4 4 0 0 1-.4 8H7.2a4.4 4.4 0 0 1-.8-8.7 5.2 5.2 0 0 1 4.1-1.8Z"
          />
          <path fill="#28A8EA" d="M14 11.5a4.2 4.2 0 0 1 6.2 3.5c0 1.7-1.3 3-3 3H9.5l4.5-6.5Z" />
        </svg>
      );

    case 'ms_excel':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="7" y="4" width="13" height="16" rx="2" fill="#185C37" />
          <rect x="13.5" y="4" width="6.5" height="8" rx="1" fill="#33C481" />
          <rect x="3" y="6.5" width="11" height="11" rx="2" fill="#107C41" />
          <path d="M6.4 9.6 10.6 14.4M10.6 9.6 6.4 14.4" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'ms_word':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="7" y="4" width="13" height="16" rx="2" fill="#185ABD" />
          <rect x="3" y="6.5" width="11" height="11" rx="2" fill="#2B579A" />
          <path d="M5.4 9.7 6.8 14.3 8.4 10.8 10 14.3 11.4 9.7" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );

    case 'ms_powerpoint':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <circle cx="13.5" cy="12" r="7.5" fill="#D24726" />
          <path d="M13.5 4.5A7.5 7.5 0 0 1 21 12h-7.5V4.5Z" fill="#FF8F6B" />
          <rect x="3" y="6.5" width="11" height="11" rx="2" fill="#B7472A" />
          <path d="M6.8 14.5V9.5h2.3a1.6 1.6 0 0 1 0 3.2H6.8" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );

    case 'supabase':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path d="M13.6 21.2c-.5.7-1.6.3-1.6-.6V13.8h7.4c1 0 1.6 1.1.9 1.9l-6.7 5.5Z" fill="#3ECF8E" />
          <path d="M10.4 2.8c.5-.7 1.6-.3 1.6.6v6.8H4.6c-1 0-1.6-1.1-.9-1.9l6.7-5.5Z" fill="#249361" />
        </svg>
      );

    case 'vercel':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path d="M12 3 22 20H2L12 3Z" fill="currentColor" />
        </svg>
      );

    case 'notion':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" strokeWidth="1.9" />
          <path d="M8 16.5V7.8l7.2 8.7V7.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );

    case 'shopify':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path fill="#95BF47" d="M5.5 7 4 19.5 14 21l6-1.8L18.2 7H5.5Z" />
          <path d="M9.2 7V5.6a2.8 2.8 0 0 1 5.6 0V7" stroke="#5E8E3E" strokeWidth="1.6" fill="none" />
          <path d="M13.4 11.4c-.3-.2-.8-.3-1.3-.3-.9 0-1.5.5-1.5 1.2 0 1.4 2.6 1.2 2.6 2.8 0 1-.8 1.6-2 1.6-.7 0-1.4-.2-1.8-.5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'openai':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="#10A37F" strokeWidth="1.8" />
          <path
            d="M12 4.5v4.2l3.6-2.1M18.5 8.2l-3.6 2.1v4.2M18.5 15.8l-3.6-2.1-3.6 2.1M12 19.5v-4.2l-3.6 2.1M5.5 15.8l3.6-2.1V9.5M5.5 8.2l3.6 2.1 3.6-2.1"
            stroke="#10A37F"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      );

    case 'aws':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <text x="12" y="12.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="currentColor" fontFamily="sans-serif">
            aws
          </text>
          <path d="M5 15.5c4.2 3 9.8 3 14 0" stroke="#FF9900" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M17.2 14.3 19.4 15.4 18.2 17.5" stroke="#FF9900" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );

    case 'airbnb':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path
            d="M12 3.2c-2.6 4.7-6.8 10-6.8 13.1a4.2 4.2 0 0 0 6.8 3.3 4.2 4.2 0 0 0 6.8-3.3c0-3.1-4.2-8.4-6.8-13.1Z"
            fill="none"
            stroke="#FF5A5F"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="14" r="1.9" fill="none" stroke="#FF5A5F" strokeWidth="1.7" />
        </svg>
      );

    case 'coinbase':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" fill="#0052FF" />
          <path
            d="M15.6 9.8A4.4 4.4 0 1 0 15.6 14.2"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      );

    case 'paypal':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path fill="#003087" d="M7.5 19.5H5l2.5-15h5.8c2.7 0 4.3 1.4 3.9 4-.4 2.8-2.4 4.4-5.4 4.4H9.4l-1.9 6.6Z" />
          <path fill="#0079C1" d="M10.2 19.5H7.8l2-11.2h4.9c2.2 0 3.6 1.1 3.3 3.3-.4 2.4-2.1 3.7-4.7 3.7h-2.1l-1 4.2Z" />
        </svg>
      );

    case 'zoom':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="4.5" fill="#2D8CFF" />
          <rect x="5.5" y="8.5" width="8.5" height="7" rx="1.6" fill="#FFFFFF" />
          <path fill="#FFFFFF" d="M15 10.6 19 8.4v7.2l-4-2.2v-2.8Z" />
        </svg>
      );

    case 'figma':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path fill="#F24E1E" d="M8.5 3h3.5v6H8.5a3 3 0 0 1 0-6Z" />
          <path fill="#FF7262" d="M12 3h3.5a3 3 0 0 1 0 6H12V3Z" />
          <path fill="#A259FF" d="M8.5 9H12v6H8.5a3 3 0 0 1 0-6Z" />
          <path fill="#1ABCFE" d="M12 12a3 3 0 1 1 6 0 3 3 0 0 1-6 0Z" />
          <path fill="#0ACF83" d="M8.5 15H12v3a3 3 0 1 1-3.5-3Z" />
        </svg>
      );

    case 'meta':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path
            d="M4.2 15.2c-1.3-2.5-.2-6.8 2.4-6.8 2.2 0 4 2.7 5.4 5 1.4-2.3 3.2-5 5.4-5 2.6 0 3.7 4.3 2.4 6.8-1 2-3.4 2.1-5.1.3L12 12.2l-2.7 3.3c-1.7 1.8-4.1 1.7-5.1-.3Z"
            fill="none"
            stroke="#0081FB"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'airtable':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path fill="#FCB400" d="M12 3.2 4 6.7l8 3.5 8-3.5-8-3.5Z" />
          <path fill="#18BFFF" d="M12.8 11.4V20l7.7-3.4V8L12.8 11.4Z" />
          <path fill="#F82B60" d="M11.2 11.4 3.5 8v8.6l7.7 3.4v-8.6Z" />
        </svg>
      );

    case 'gemini':
    case 'gemini_ai':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c1.9-1.8 3-4.4 3-7.6Z" />
          <path fill="#34A853" d="M12 22c2.8 0 5.1-.9 6.8-2.5l-3.3-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.8v2.7A10 10 0 0 0 12 22Z" />
          <path fill="#FBBC05" d="M6.2 13.6a6 6 0 0 1 0-3.2V7.7H2.8a10 10 0 0 0 0 8.6l3.4-2.7Z" />
          <path fill="#EA4335" d="M12 6.1c1.5 0 2.9.5 4 1.6l3-3A10 10 0 0 0 2.8 7.7l3.4 2.7C7 7.9 9.3 6.1 12 6.1Z" />
        </svg>
      );

    case 'postgresql':
    case 'postgres':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path
            fill="#336791"
            d="M16.9 4.6c-1.5-.8-3.2-.6-4.5.3-.3.2-.5.2-.8 0-1.3-.9-3-1.1-4.5-.3C4.8 5.9 4.2 8.9 5 11.7c.7 2.5 2.4 5.2 4.3 5.2.9 0 1.4-.5 1.8-1.2.2-.4.3-.4.5 0 .3.6.7 1 1.4 1v2.6c0 1.1.8 1.9 1.9 1.9 1.1 0 1.9-.8 1.9-1.9v-4.9c1.9-1.7 2.8-4.7 2.1-7.4-.4-1.2-1.1-2-2-2.4Z"
          />
          <circle cx="9.6" cy="9.4" r="1.05" fill="#FFFFFF" />
          <circle cx="14.4" cy="9.4" r="1.05" fill="#FFFFFF" />
          <path
            d="M12 11.2v4.6c0 .8-.5 1.3-1.1 1.3M15.4 12.2c.2 1.8-.3 3.4-1.3 4.3"
            stroke="#FFFFFF"
            strokeWidth="1.25"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      );

    case 'react':
    case 'react_vite':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="2.1" fill="#06B6D4" />
          <g fill="none" stroke="#06B6D4" strokeWidth="1.45">
            <ellipse cx="12" cy="12" rx="9.5" ry="3.8" />
            <ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(60 12 12)" />
            <ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(120 12 12)" />
          </g>
        </svg>
      );

    case 'mpesa':
    case 'm_pesa':
      return (
        <svg viewBox="0 0 28 24" width={Math.round(size * 1.15)} height={size} className={className} aria-hidden="true">
          <rect x="8.5" y="1.5" width="11" height="14" rx="2.2" fill="#EF4444" />
          <rect x="10.2" y="3.5" width="7.6" height="8" rx="1" fill="#FFFFFF" />
          <path d="M12 7.5h4.2M14.5 5.4l2.1 2.1-2.1 2.1" stroke="#16A34A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <rect x="1.5" y="14.5" width="25" height="8" rx="2.5" fill="#16A34A" />
          <text
            x="14"
            y="20.1"
            textAnchor="middle"
            fontSize="6.2"
            fontWeight="800"
            fill="#FFFFFF"
            fontFamily="sans-serif"
          >
            m-pesa
          </text>
        </svg>
      );

    case 'stripe_wordmark':
      return (
        <svg viewBox="0 0 64 24" width={Math.round(size * 2.2)} height={size} className={className} aria-hidden="true">
          <text
            x="2"
            y="18.5"
            fontSize="19"
            fontWeight="800"
            letterSpacing="-0.8"
            fill="#635BFF"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            stripe
          </text>
        </svg>
      );

    case 'selvix_host':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path
            d="M6.8 18.2h10.8a4.2 4.2 0 0 0 .8-8.3A5.8 5.8 0 0 0 7 8.4a4.6 4.6 0 0 0-.2 9.8Z"
            fill="#E0F2FE"
            stroke="#0284C7"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="8" y="10.2" width="8" height="2.6" rx="0.9" fill="#0B57D0" />
          <rect x="8" y="13.8" width="8" height="2.6" rx="0.9" fill="#0284C7" />
          <circle cx="9.6" cy="11.5" r="0.6" fill="#FFFFFF" />
          <circle cx="9.6" cy="15.1" r="0.6" fill="#FFFFFF" />
        </svg>
      );

    case 'custom_ssl':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path
            d="M12 2.4 4.4 5.6v5.7c0 4.9 3.2 9.3 7.6 10.6 4.4-1.3 7.6-5.7 7.6-10.6V5.6L12 2.4Z"
            fill="#1D4ED8"
          />
          <path
            d="M12 2.4 4.4 5.6v5.7c0 4.9 3.2 9.3 7.6 10.6V2.4Z"
            fill="#2563EB"
          />
          <rect x="9.1" y="11" width="5.8" height="4.8" rx="1.2" fill="#FFFFFF" />
          <path
            d="M10.2 11V9.5a1.8 1.8 0 0 1 3.6 0V11"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            fill="none"
          />
          <circle cx="12" cy="13.4" r="0.7" fill="#1D4ED8" />
        </svg>
      );

    default: {
      const letter = (name || id || 'S').trim().charAt(0).toUpperCase();
      return (
        <span
          className={`inline-flex items-center justify-center rounded-md text-white font-bold select-none ${className}`}
          style={{
            width: size,
            height: size,
            fontSize: Math.max(10, Math.round(size * 0.5)),
            backgroundColor: brandColor || '#0B57D0',
          }}
        >
          {letter}
        </span>
      );
    }
  }
};
