import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { getDecryptedIntegrationTokens } from './admin/platformCatalogService.ts';
import { getEffectiveDomainConfig } from './deployment/domainManagementService.ts';
import {
  getEmailBrandingConfig,
  getUnsubscribedEmailSet,
  signUnsubscribeToken,
} from './admin/emailPlatformConfigService.ts';
import type { EmailBrandingConfigDTO } from '../../shared/types/models.ts';

export interface EmailSendResult {
  sent: boolean;
  configured: boolean;
  provider: 'smtp' | 'resend' | 'none';
  messageId?: string;
  error?: string;
}

interface SmtpRuntimeConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHttpUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function isLocalOrEphemeralHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  return (
    !h ||
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h.endsWith('.local') ||
    h.endsWith('.run.app')
  );
}

function sanitizePublicImageUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const clean = sanitizeHttpUrl(rawUrl);
  if (!clean) return null;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:' || isLocalOrEphemeralHost(parsed.hostname)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractEmailAddress(raw: string): string {
  const match = raw.match(/<([^>]+)>/);
  return (match ? match[1] : raw).trim().toLowerCase();
}

function extractEmailDomain(raw: string): string {
  const addr = extractEmailAddress(raw);
  const atIdx = addr.lastIndexOf('@');
  return atIdx !== -1 ? addr.slice(atIdx + 1).trim().toLowerCase() : '';
}

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function readSmtpConfig(supportEmail: string): SmtpRuntimeConfig | null {
  const host = stripWrappingQuotes(process.env.SMTP_HOST || '');
  const user = stripWrappingQuotes(process.env.SMTP_USER || '');
  const pass = stripWrappingQuotes(process.env.SMTP_PASS || '');
  if (!host || !user || !pass) {
    return null;
  }
  const rawPort = Number(stripWrappingQuotes(process.env.SMTP_PORT || '465'));
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 465;
  const secureEnv = stripWrappingQuotes(process.env.SMTP_SECURE || '').toLowerCase();
  const secure =
    secureEnv === 'true' ? true : secureEnv === 'false' ? false : port === 465;
  const rawFrom =
    stripWrappingQuotes(process.env.SMTP_FROM || '') || (user.includes('@') ? user : supportEmail);
  const from = rawFrom.includes('<') ? rawFrom : `Selvix AI Builder <${rawFrom}>`;

  return { host, port, secure, user, pass, from };
}

let smtpAuthCooldown: { fingerprint: string; retryAfter: number; message: string } | null = null;
const SMTP_AUTH_COOLDOWN_MS = 10 * 60_000;

function computeSmtpFingerprint(smtp: SmtpRuntimeConfig): string {
  return crypto
    .createHash('sha256')
    .update(`${smtp.host}|${smtp.port}|${smtp.user}|${smtp.pass}`)
    .digest('hex')
    .slice(0, 16);
}

function isSmtpAuthError(err: unknown, message: string): boolean {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const responseCode =
    err && typeof err === 'object' && 'responseCode' in err
      ? Number((err as { responseCode?: unknown }).responseCode || 0)
      : 0;
  return (
    code === 'EAUTH' ||
    responseCode === 535 ||
    /\b535\b|invalid login|incorrect authentication|authentication failed/i.test(message)
  );
}

const FREE_PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'ymail.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
]);

const SIMPLE_EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const SIMPLE_DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;

export function normalizeResendFromAddress(
  rawCandidate: string | undefined | null,
  fallbackSupportEmail: string
): string {
  const fallbackAddr = SIMPLE_EMAIL_RE.test(extractEmailAddress(fallbackSupportEmail))
    ? extractEmailAddress(fallbackSupportEmail)
    : 'support@selvixtech.online';

  let cleaned = stripWrappingQuotes(rawCandidate || '');
  cleaned = cleaned.replace(/^(?:RESEND_FROM_EMAIL|SMTP_FROM)\s*=\s*/i, '').trim();
  cleaned = stripWrappingQuotes(cleaned).replace(/[,;]+$/, '').trim();

  if (!cleaned) {
    return `Selvix AI Builder <${fallbackAddr}>`;
  }

  // Case 1: "Display Name <user@domain.com>" (even if trailing '>' was dropped)
  const angleMatch = cleaned.match(/^([^<>]*)<([^<>]+)>?$/);
  if (angleMatch) {
    const displayName = angleMatch[1].trim().replace(/^["']|["']$/g, '') || 'Selvix AI Builder';
    const addr = angleMatch[2].trim().toLowerCase();
    if (SIMPLE_EMAIL_RE.test(addr)) {
      return `${displayName} <${addr}>`;
    }
  }

  // Case 2: plain email address
  if (SIMPLE_EMAIL_RE.test(cleaned.toLowerCase())) {
    return `Selvix AI Builder <${cleaned.toLowerCase()}>`;
  }

  // Case 3: accidental URL or bare domain (e.g. "https://selvixtech.online" or "selvixtech.online")
  let possibleHost = cleaned.toLowerCase();
  if (/^https?:\/\//i.test(possibleHost)) {
    try {
      possibleHost = new URL(possibleHost).hostname.toLowerCase();
    } catch {
      possibleHost = '';
    }
  } else {
    possibleHost = possibleHost.split('/')[0].split('?')[0].trim();
  }
  if (possibleHost.startsWith('www.')) {
    possibleHost = possibleHost.slice(4);
  }
  if (possibleHost && SIMPLE_DOMAIN_RE.test(possibleHost) && !FREE_PERSONAL_EMAIL_DOMAINS.has(possibleHost)) {
    return `Selvix AI Builder <support@${possibleHost}>`;
  }

  return `Selvix AI Builder <${fallbackAddr}>`;
}

function domainMatchesVerified(senderDomain: string, verifiedDomains: string[]): boolean {
  const d = senderDomain.trim().toLowerCase();
  if (!d) return false;
  return verifiedDomains.some((v) => {
    const vd = v.trim().toLowerCase();
    return d === vd || d.endsWith(`.${vd}`);
  });
}

let verifiedResendDomainsCache: {
  keyHash: string;
  domains: string[];
  expiresAt: number;
} | null = null;
const lastResendFromNote = new Set<string>();

export async function fetchVerifiedResendDomains(
  resendKey: string,
  forceRefresh = false
): Promise<string[]> {
  if (!resendKey) return [];
  const keyHash = crypto.createHash('sha256').update(resendKey).digest('hex').slice(0, 12);
  const now = Date.now();
  if (
    !forceRefresh &&
    verifiedResendDomainsCache &&
    verifiedResendDomainsCache.keyHash === keyHash &&
    verifiedResendDomainsCache.expiresAt > now
  ) {
    return verifiedResendDomainsCache.domains;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let res: Response;
    try {
      res = await fetch('https://api.resend.com/domains', {
        headers: { Authorization: `Bearer ${resendKey}` },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!res.ok) {
      return verifiedResendDomainsCache?.keyHash === keyHash ? verifiedResendDomainsCache.domains : [];
    }
    const body = (await res.json().catch(() => ({}))) as {
      data?: Array<{ name?: unknown; status?: unknown }>;
    };
    const verified = Array.isArray(body.data)
      ? body.data
          .filter(
            (d) =>
              typeof d?.name === 'string' &&
              typeof d?.status === 'string' &&
              d.status.toLowerCase() === 'verified'
          )
          .map((d) => String(d.name).trim().toLowerCase())
          .filter((d) => SIMPLE_DOMAIN_RE.test(d))
      : [];

    verifiedResendDomainsCache = {
      keyHash,
      domains: verified,
      expiresAt: now + 10 * 60_000,
    };
    return verified;
  } catch {
    return [];
  }
}

export async function resolveResendFromAddress(
  resendKey: string,
  supportEmail: string,
  forceRefresh = false
): Promise<{ from: string; verifiedDomains: string[]; autoCorrected: boolean }> {
  const rawEnv = process.env.RESEND_FROM_EMAIL || process.env.SMTP_FROM || '';
  const normalized = normalizeResendFromAddress(rawEnv, supportEmail);
  const candidateAddr = extractEmailAddress(normalized);
  const candidateDomain = extractEmailDomain(candidateAddr);
  const candidateDisplayMatch = normalized.match(/^([^<>]+)</);
  const displayName = candidateDisplayMatch?.[1]?.trim() || 'Selvix AI Builder';

  const isPersonal = FREE_PERSONAL_EMAIL_DOMAINS.has(candidateDomain);
  const shouldCheckDomains = Boolean(resendKey) && (forceRefresh || isPersonal || candidateDomain.length > 0);
  const verifiedDomains = shouldCheckDomains
    ? await fetchVerifiedResendDomains(resendKey, forceRefresh)
    : [];

  if (verifiedDomains.length > 0) {
    if (!isPersonal && domainMatchesVerified(candidateDomain, verifiedDomains)) {
      return { from: normalized, verifiedDomains, autoCorrected: false };
    }
    // Prefer selvixtech.online if verified, otherwise use the first verified domain
    const preferredDomain =
      verifiedDomains.find((d) => d === 'selvixtech.online') ||
      verifiedDomains.find((d) => d.endsWith('selvixtech.online')) ||
      verifiedDomains[0];
    const correctedAddr = `support@${preferredDomain}`;
    const correctedFrom = `${displayName} <${correctedAddr}>`;
    const noteKey = `${candidateDomain}->${preferredDomain}`;
    if (!lastResendFromNote.has(noteKey)) {
      lastResendFromNote.add(noteKey);
      console.info(
        `[Email Resend] Using verified sending domain "${preferredDomain}" instead of unverified/invalid sender domain "${candidateDomain || 'empty'}".`
      );
    }
    return { from: correctedFrom, verifiedDomains, autoCorrected: true };
  }

  return { from: normalized, verifiedDomains, autoCorrected: false };
}

function isResendSenderDomainError(status: number, errBody: string): boolean {
  if (status !== 403 && status !== 422 && status !== 400) return false;
  return /domain is not verified|invalid.{0,10}from|not allowed to send|only send testing emails|verify a domain/i.test(
    errBody
  );
}

export async function getEmailDeliveryStatus(): Promise<{
  configured: boolean;
  provider: 'smtp' | 'resend' | 'none';
  fromAddress: string;
}> {
  const [domainCfg, tokens] = await Promise.all([
    getEffectiveDomainConfig().catch(() => ({
      supportEmail: 'support@selvixtech.online',
      studioUrl: 'https://builder.selvixtech.online',
    })),
    getDecryptedIntegrationTokens().catch(() => ({ resendKey: '' })),
  ]);

  if (tokens.resendKey) {
    const resolved = await resolveResendFromAddress(tokens.resendKey, domainCfg.supportEmail);
    return {
      configured: true,
      provider: 'resend',
      fromAddress: resolved.from,
    };
  }
  const smtp = readSmtpConfig(domainCfg.supportEmail);
  if (smtp) {
    const fp = computeSmtpFingerprint(smtp);
    if (!smtpAuthCooldown || smtpAuthCooldown.fingerprint !== fp || Date.now() >= smtpAuthCooldown.retryAfter) {
      return { configured: true, provider: 'smtp', fromAddress: smtp.from };
    }
    return { configured: false, provider: 'smtp', fromAddress: smtp.from };
  }
  return { configured: false, provider: 'none', fromAddress: domainCfg.supportEmail };
}

async function deliverEmail(params: {
  toEmail: string;
  subject: string;
  text: string;
  html: string;
  unsubscribeUrl?: string;
  isTransactional?: boolean;
  preferProvider?: 'resend';
  allowFallback?: boolean;
}): Promise<EmailSendResult> {
  const to = params.toEmail.trim().toLowerCase();
  if (!to || !to.includes('@')) {
    return { sent: false, configured: false, provider: 'none', error: 'Invalid recipient email.' };
  }

  const [domainCfg, tokens] = await Promise.all([
    getEffectiveDomainConfig().catch(() => ({
      supportEmail: 'support@selvixtech.online',
      studioUrl: 'https://builder.selvixtech.online',
      studioDomain: 'builder.selvixtech.online',
    })),
    getDecryptedIntegrationTokens().catch(() => ({ resendKey: '' })),
  ]);

  const includeUnsubscribeHeaders = Boolean(params.unsubscribeUrl) && !params.isTransactional;

  const postToResend = async (fromAddress: string) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokens.resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [to],
          subject: params.subject,
          text: params.text,
          html: params.html,
          ...(includeUnsubscribeHeaders && params.unsubscribeUrl
            ? {
                headers: {
                  'List-Unsubscribe': `<${params.unsubscribeUrl}>`,
                  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
                },
              }
            : {}),
        }),
        signal: controller.signal,
      });
      return res;
    } finally {
      clearTimeout(timeout);
    }
  };

  const tryResend = async (): Promise<EmailSendResult> => {
    if (!tokens.resendKey) {
      return {
        sent: false,
        configured: false,
        provider: 'resend',
        error: 'Resend API key is not configured.',
      };
    }
    try {
      let resolved = await resolveResendFromAddress(tokens.resendKey, domainCfg.supportEmail);
      let res = await postToResend(resolved.from);

      if (!res.ok) {
        let errBody = await res.text().catch(() => '');
        // If Resend rejected the `from` address or domain, refresh verified domains and retry once
        if (isResendSenderDomainError(res.status, errBody)) {
          const refreshed = await resolveResendFromAddress(
            tokens.resendKey,
            domainCfg.supportEmail,
            true
          );
          if (refreshed.from !== resolved.from) {
            resolved = refreshed;
            res = await postToResend(resolved.from);
            if (!res.ok) {
              errBody = await res.text().catch(() => '');
            }
          }
        }
        if (!res.ok) {
          const verifiedHint =
            resolved.verifiedDomains.length > 0
              ? ` (verified domains: ${resolved.verifiedDomains.join(', ')})`
              : ' (verify your sending domain in Resend Dashboard)';
          return {
            sent: false,
            configured: true,
            provider: 'resend',
            error: `Resend HTTP ${res.status}: ${errBody.slice(0, 180)}${isResendSenderDomainError(res.status, errBody) ? verifiedHint : ''}`,
          };
        }
      }
      const payload = (await res.json().catch(() => ({}))) as { id?: unknown };
      const messageId = typeof payload.id === 'string' && payload.id.trim() ? payload.id.trim() : undefined;
      return { sent: true, configured: true, provider: 'resend', messageId };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Resend delivery failed.';
      console.error('[Email Resend Error]', message);
      return { sent: false, configured: true, provider: 'resend', error: message };
    }
  };

  // Prefer Resend whenever configured so stale SMTP credentials never cause 535 errors
  if (tokens.resendKey) {
    const resendResult = await tryResend();
    if (resendResult.sent || params.allowFallback === false) {
      return resendResult;
    }
  } else if (params.preferProvider === 'resend' && params.allowFallback === false) {
    return {
      sent: false,
      configured: false,
      provider: 'resend',
      error: 'Resend API key is not configured yet.',
    };
  }

  const smtp = readSmtpConfig(domainCfg.supportEmail);
  if (smtp) {
    const fingerprint = computeSmtpFingerprint(smtp);
    if (
      smtpAuthCooldown &&
      smtpAuthCooldown.fingerprint === fingerprint &&
      Date.now() < smtpAuthCooldown.retryAfter
    ) {
      return {
        sent: false,
        configured: false,
        provider: 'smtp',
        error: smtpAuthCooldown.message,
      };
    }

    try {
      const fromAddr = extractEmailAddress(smtp.from);
      const fromDomain = extractEmailDomain(fromAddr) || domainCfg.studioDomain || 'selvixtech.online';
      const supportDomain = extractEmailDomain(domainCfg.supportEmail);
      const safeReplyTo =
        supportDomain && supportDomain === fromDomain ? domainCfg.supportEmail : undefined;
      const envelopeFrom = smtp.user.includes('@')
        ? extractEmailAddress(smtp.user)
        : fromAddr;

      const transporter = nodemailer.createTransport({
        name: fromDomain,
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        auth: {
          user: smtp.user,
          pass: smtp.pass,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      });

      const info = await transporter.sendMail({
        from: smtp.from,
        to,
        ...(envelopeFrom ? { envelope: { from: envelopeFrom, to } } : {}),
        ...(safeReplyTo && safeReplyTo !== fromAddr ? { replyTo: safeReplyTo } : {}),
        messageId: `<${crypto.randomUUID()}@${fromDomain}>`,
        subject: params.subject,
        text: params.text,
        html: params.html,
        ...(includeUnsubscribeHeaders && params.unsubscribeUrl
          ? {
              headers: {
                'List-Unsubscribe': `<${params.unsubscribeUrl}>`,
                'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
              },
            }
          : {}),
      });

      if (smtpAuthCooldown?.fingerprint === fingerprint) {
        smtpAuthCooldown = null;
      }

      return {
        sent: true,
        configured: true,
        provider: 'smtp',
        messageId: typeof info.messageId === 'string' ? info.messageId : undefined,
      };
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : 'SMTP delivery failed.';
      if (isSmtpAuthError(err, rawMessage)) {
        const friendly =
          'SMTP authentication failed (535). Verify SMTP_USER and SMTP_PASS (use an App Password if required) or configure RESEND_API_KEY.';
        smtpAuthCooldown = {
          fingerprint,
          retryAfter: Date.now() + SMTP_AUTH_COOLDOWN_MS,
          message: friendly,
        };
        console.warn('[Email SMTP] Pausing SMTP for 10m after authentication failure (535).');
        return { sent: false, configured: false, provider: 'smtp', error: friendly };
      }
      console.warn('[Email SMTP Warning]', rawMessage);
      return { sent: false, configured: true, provider: 'smtp', error: rawMessage };
    }
  }

  return {
    sent: false,
    configured: false,
    provider: 'none',
    error: 'Resend API key (or valid SMTP settings) are not configured yet.',
  };
}

function buildSocialIconsRowHtml(branding: EmailBrandingConfigDTO): string {
  const links = branding.socialLinks || {};
  const items: Array<{ key: string; label: string; glyph: string; url?: string }> = [
    { key: 'x', label: 'X', glyph: '𝕏', url: links.x },
    { key: 'instagram', label: 'Instagram', glyph: '◎', url: links.instagram },
    { key: 'facebook', label: 'Facebook', glyph: 'f', url: links.facebook },
    { key: 'youtube', label: 'YouTube', glyph: '▶', url: links.youtube },
    { key: 'linkedin', label: 'LinkedIn', glyph: 'in', url: links.linkedin },
    { key: 'tiktok', label: 'TikTok', glyph: '♪', url: links.tiktok },
    { key: 'website', label: 'Website', glyph: '🌐', url: links.website },
  ];

  const active = items
    .map((item) => {
      const safe = item.url ? sanitizeHttpUrl(item.url) : null;
      if (!safe) return '';
      return `<td style="padding:0 10px;">
        <a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(item.label)}" style="display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:8px;background:#262624;border:1px solid #3A3A36;color:#F5F5F4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;font-weight:700;text-decoration:none;">${escapeHtml(item.glyph)}</a>
      </td>`;
    })
    .filter(Boolean);

  if (active.length === 0) return '';
  return `<table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 20px;"><tr>${active.join('')}</tr></table>`;
}

export function renderSelvixBrandedEmailHtml(params: {
  preheader: string;
  heading: string;
  recipientEmail: string;
  bodyHtml: string;
  studioUrl: string;
  supportEmail: string;
  branding: EmailBrandingConfigDTO;
  bannerImageUrl?: string;
  unsubscribeUrl?: string;
}): string {
  const safeStudioUrl = sanitizeHttpUrl(params.studioUrl) || 'https://builder.selvixtech.online';
  const privacyUrl = `${safeStudioUrl.replace(/\/+$/, '')}/privacy`;
  const termsUrl = `${safeStudioUrl.replace(/\/+$/, '')}/terms`;
  const unsubUrl =
    params.unsubscribeUrl ||
    `${safeStudioUrl.replace(/\/+$/, '')}/api/auth/unsubscribe?email=${encodeURIComponent(params.recipientEmail)}&sig=${encodeURIComponent(signUnsubscribeToken(params.recipientEmail))}`;
  const logoImgUrl = `${safeStudioUrl.replace(/\/+$/, '')}/favicon-96x96.png`;
  const safeBanner = sanitizePublicImageUrl(params.bannerImageUrl);

  const verifiedTickHtml = params.branding.verifiedBadgeEnabled
    ? `<span title="Verified Sender" style="display:inline-block;vertical-align:middle;margin-left:6px;width:16px;height:16px;line-height:16px;text-align:center;border-radius:999px;background:#3B82F6;color:#FFFFFF;font-size:10px;font-weight:700;">✓</span>`
    : '';

  const socialHtml = buildSocialIconsRowHtml(params.branding);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.heading)}</title>
</head>
<body style="margin:0;padding:0;background:#0C0C0B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#F5F5F4;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0C0C0B;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#161513;border-radius:20px;border:1px solid #2A2926;overflow:hidden;">
          <!-- Brand Header with Logo & Verified Badge -->
          <tr>
            <td style="padding:26px 28px 18px;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px;">
                    <img src="${escapeHtml(logoImgUrl)}" alt="Selvix AI Builder" width="32" height="32" style="display:block;width:32px;height:32px;border-radius:9px;background:#0B1F4A;border:1px solid #2563EB;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <span style="font-size:18px;font-weight:700;letter-spacing:-0.02em;color:#FFFFFF;vertical-align:middle;">Selvix AI Builder</span>${verifiedTickHtml}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          ${
            safeBanner
              ? `<!-- Featured Attached Banner Image -->
          <tr>
            <td style="padding:0 28px 20px;">
              <img src="${escapeHtml(safeBanner)}" alt="${escapeHtml(params.heading)}" style="display:block;width:100%;max-height:290px;object-fit:cover;border-radius:16px;border:1px solid #2E2D2A;" />
            </td>
          </tr>`
              : ''
          }

          <!-- Main Heading & Body -->
          <tr>
            <td style="padding:4px 28px 24px;">
              <h1 style="margin:0 0 18px;font-size:24px;line-height:1.25;font-weight:700;letter-spacing:-0.02em;color:#FFFFFF;">${escapeHtml(params.heading)}</h1>
              <div style="font-size:15px;line-height:1.68;color:#D6D3D1;">
                ${params.bodyHtml}
              </div>
              <p style="margin:22px 0 0;font-size:15px;line-height:1.6;color:#E7E5E4;">
                Best,<br />
                <strong>Team Selvix AI Builder</strong>
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 28px;">
              <div style="height:1px;background:#292825;"></div>
            </td>
          </tr>

          <!-- Footer Notice, Terms / Privacy / Unsubscribe, Socials, Company Info -->
          <tr>
            <td style="padding:24px 28px 18px;text-align:center;">
              <p style="margin:0 0 18px;font-size:12px;line-height:1.6;color:#A8A29E;">
                We sent this email to <span style="color:#60A5FA;text-decoration:none;">${escapeHtml(params.recipientEmail)}</span> because you have a <strong>Selvix AI Builder</strong> account. ${escapeHtml(params.branding.footerTagline)} You can unsubscribe at any time using the link below.
              </p>

              <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 20px;">
                <tr>
                  <td style="padding:0 16px;">
                    <a href="${escapeHtml(termsUrl)}" style="font-size:13px;color:#E7E5E4;text-decoration:underline;">Terms</a>
                  </td>
                  <td style="padding:0 16px;">
                    <a href="${escapeHtml(privacyUrl)}" style="font-size:13px;color:#E7E5E4;text-decoration:underline;">Privacy</a>
                  </td>
                  <td style="padding:0 16px;">
                    <a href="${escapeHtml(unsubUrl)}" style="font-size:13px;color:#E7E5E4;text-decoration:underline;">Unsubscribe</a>
                  </td>
                </tr>
              </table>

              ${socialHtml}

              <p style="margin:0;font-size:12px;line-height:1.6;color:#78716C;">
                <strong style="color:#A8A29E;">${escapeHtml(params.branding.companyName)}</strong><br />
                ${escapeHtml(params.branding.companyAddress)}<br />
                Support: <a href="mailto:${escapeHtml(params.supportEmail)}" style="color:#60A5FA;text-decoration:none;">${escapeHtml(params.supportEmail)}</a>
              </p>
            </td>
          </tr>

          <!-- Signature Selvix Wordmark -->
          <tr>
            <td style="padding:12px 20px 22px;text-align:center;">
              <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:32px;line-height:1.1;font-weight:800;letter-spacing:-0.03em;color:#FFFFFF;">Selvix</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderSelvixBrandedEmailText(params: {
  heading: string;
  bodyText: string;
  recipientEmail: string;
  studioUrl: string;
  supportEmail: string;
  branding: EmailBrandingConfigDTO;
  unsubscribeUrl: string;
}): string {
  const base = params.studioUrl.replace(/\/+$/, '');
  return [
    `Selvix AI Builder`,
    `${params.heading}`,
    '',
    params.bodyText.trim(),
    '',
    'Best,',
    'Team Selvix AI Builder',
    '',
    '---',
    `We sent this email to ${params.recipientEmail} because you have a Selvix AI Builder account. ${params.branding.footerTagline}`,
    `Terms: ${base}/terms`,
    `Privacy: ${base}/privacy`,
    `Unsubscribe: ${params.unsubscribeUrl}`,
    `${params.branding.companyName} | ${params.branding.companyAddress}`,
    `Support: ${params.supportEmail}`,
  ].join('\n');
}

async function resolveMailContext(recipientEmail: string, explicitStudioUrl?: string) {
  const [domainCfg, branding] = await Promise.all([
    getEffectiveDomainConfig().catch(() => ({
      supportEmail: 'support@selvixtech.online',
      studioUrl: 'https://builder.selvixtech.online',
      studioDomain: 'builder.selvixtech.online',
    })),
    getEmailBrandingConfig(),
  ]);
  const fallbackStudioUrl = sanitizeHttpUrl(domainCfg.studioUrl) || 'https://builder.selvixtech.online';
  const candidateUrl = explicitStudioUrl ? sanitizeHttpUrl(explicitStudioUrl) : null;
  let studioUrl = fallbackStudioUrl;
  if (candidateUrl) {
    try {
      const parsed = new URL(candidateUrl);
      if (parsed.protocol === 'https:' && !isLocalOrEphemeralHost(parsed.hostname)) {
        studioUrl = candidateUrl;
      }
    } catch {
      studioUrl = fallbackStudioUrl;
    }
  }
  const unsubscribeUrl = `${studioUrl.replace(/\/+$/, '')}/api/auth/unsubscribe?email=${encodeURIComponent(recipientEmail.trim().toLowerCase())}&sig=${encodeURIComponent(signUnsubscribeToken(recipientEmail))}`;
  return { domainCfg, branding, studioUrl, unsubscribeUrl };
}

export async function sendWelcomeEmail(params: {
  toEmail: string;
  fullName: string;
  loginProvider: 'email' | 'github' | 'google' | 'apple';
  studioUrl?: string;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(
    params.toEmail,
    params.studioUrl
  );
  const safeName = escapeHtml(params.fullName || 'Builder');
  const providerLabel =
    params.loginProvider === 'github'
      ? 'GitHub'
      : params.loginProvider === 'google'
      ? 'Google'
      : params.loginProvider === 'apple'
      ? 'Apple'
      : 'Email & Password';

  const heading = `Karibu Selvix AI Builder, ${params.fullName || 'Builder'}`;
  const html = renderSelvixBrandedEmailHtml({
    preheader: heading,
    heading,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 14px;">Akaunti yako ya <strong>Selvix AI Builder</strong> imefunguliwa kikamilifu kupitia <strong>${escapeHtml(providerLabel)}</strong>. Sasa unaweza kuunda tovuti, maduka ya mtandaoni yenye M-Pesa, na mifumo ya biashara kwa dakika chache.</p>
      <div style="margin:22px 0;">
        <a href="${escapeHtml(studioUrl)}" style="display:inline-block;padding:12px 24px;border-radius:11px;background:#2563EB;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">Fungua Workspace Yako &rarr;</a>
      </div>
      <p style="margin:0;font-size:13px;color:#A8A29E;">Welcome aboard. Describe what you want to build and launch live anytime.</p>
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Habari ${params.fullName || 'Builder'},\n\nAkaunti yako ya Selvix AI Builder imefunguliwa kikamilifu kupitia ${providerLabel}. Sasa unaweza kuunda tovuti, maduka ya mtandaoni yenye M-Pesa, na mifumo ya biashara.\n\nFungua workspace yako: ${studioUrl}`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: params.toEmail,
    subject: 'Karibu Selvix AI Builder - Akaunti yako iko tayari',
    text,
    html,
    unsubscribeUrl,
    isTransactional: true,
  });
}

export async function sendPasswordResetOtpEmail(params: {
  toEmail: string;
  fullName: string;
  otpCode: string;
  expiresMinutes?: number;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const ttl = params.expiresMinutes ?? 15;
  const firstName = (params.fullName || 'Builder').trim().split(/\s+/)[0] || 'Builder';
  const safeFirstName = escapeHtml(firstName);
  const digits = params.otpCode.replace(/\D/g, '').slice(0, 6).split('');

  const digitBoxesHtml = digits
    .map(
      (d) =>
        `<td style="padding:0 4px;">
          <div style="width:40px;height:48px;line-height:48px;text-align:center;border-radius:10px;background:#22211E;border:1px solid #3F3E39;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:24px;font-weight:700;color:#FFFFFF;">${escapeHtml(d)}</div>
        </td>`
    )
    .join('');

  const heading = `${firstName}, here is your PIN ${params.otpCode}`;
  const html = renderSelvixBrandedEmailHtml({
    preheader: heading,
    heading,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi <strong>${safeFirstName}</strong>,</p>
      <p style="margin:0 0 18px;">Enter this verification code to complete your password reset on <strong>Selvix AI Builder</strong>:</p>
      <div style="margin:18px 0;padding:18px 16px;border-radius:14px;background:#1F1E1B;border:1px solid #33312D;text-align:center;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#93C5FD;margin-bottom:12px;">Verification PIN</div>
        <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 12px;">
          <tr>${digitBoxesHtml}</tr>
        </table>
        <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:22px;font-weight:700;letter-spacing:4px;color:#FFFFFF;">${escapeHtml(params.otpCode)}</div>
      </div>
      <p style="margin:0 0 8px;font-size:13px;color:#A8A29E;">Namba hii itaisha muda wake baada ya <strong>dakika ${ttl}</strong>. Usimpe mtu yeyote namba hii.</p>
      <p style="margin:0;font-size:13px;color:#78716C;">If you did not request this PIN, you can safely ignore this email.</p>
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Hi ${firstName},\n\nEnter this verification code to complete your password reset on Selvix AI Builder:\n\nVerification PIN: ${params.otpCode}\n\nThis code expires in ${ttl} minutes. If you did not request this PIN, you can safely ignore this email.`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `${firstName}, your Selvix AI Builder verification code: ${params.otpCode}`,
    text,
    html,
    unsubscribeUrl,
    isTransactional: true,
  });
}

export async function sendSignupVerificationOtpEmail(params: {
  toEmail: string;
  fullName: string;
  otpCode: string;
  expiresMinutes?: number;
  whatsappMasked?: string | null;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const ttl = params.expiresMinutes ?? 10;
  const firstName = (params.fullName || 'Builder').trim().split(/\s+/)[0] || 'Builder';
  const safeFirstName = escapeHtml(firstName);
  const digits = params.otpCode.replace(/\D/g, '').slice(0, 6).split('');

  const digitBoxesHtml = digits
    .map(
      (d) =>
        `<td style="padding:0 4px;">
          <div style="width:40px;height:48px;line-height:48px;text-align:center;border-radius:10px;background:#22211E;border:1px solid #3F3E39;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:24px;font-weight:700;color:#FFFFFF;">${escapeHtml(d)}</div>
        </td>`
    )
    .join('');

  const waNoteHtml = params.whatsappMasked
    ? `<p style="margin:0 0 12px;font-size:13px;color:#A8A29E;">Code hii pia imetumwa kwenye namba yako ya WhatsApp <strong style="color:#FFFFFF;">${escapeHtml(params.whatsappMasked)}</strong>.</p>`
    : '';
  const waNoteText = params.whatsappMasked
    ? `\nThis code was also sent to your WhatsApp number (${params.whatsappMasked}).\n`
    : '';

  const heading = `Thibitisha akaunti yako: ${params.otpCode}`;
  const html = renderSelvixBrandedEmailHtml({
    preheader: `Namba yako ya uthibitisho ya Selvix AI Builder ni ${params.otpCode}`,
    heading,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 12px;">Habari <strong>${safeFirstName}</strong>,</p>
      <p style="margin:0 0 18px;">Karibu kwenye <strong>Selvix AI Builder</strong>! Tumia namba hii ya tarakimu 6 kuthibitisha akaunti yako:</p>
      <div style="margin:18px 0;padding:18px 16px;border-radius:14px;background:#1F1E1B;border:1px solid #33312D;text-align:center;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#34D399;margin-bottom:12px;">Account Verification Code</div>
        <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 12px;">
          <tr>${digitBoxesHtml}</tr>
        </table>
        <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:22px;font-weight:700;letter-spacing:4px;color:#FFFFFF;">${escapeHtml(params.otpCode)}</div>
      </div>
      ${waNoteHtml}
      <p style="margin:0 0 8px;font-size:13px;color:#A8A29E;">Namba hii itaisha muda wake baada ya <strong>dakika ${ttl}</strong>. Usimpe mtu yeyote namba hii.</p>
      <p style="margin:0;font-size:13px;color:#78716C;">Ikiwa hukuunda akaunti hii, puuza barua pepe hii.</p>
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Habari ${firstName},\n\nKaribu kwenye Selvix AI Builder! Tumia code hii ya tarakimu 6 kuthibitisha akaunti yako:\n\nVerification Code: ${params.otpCode}\n${waNoteText}\nCode hii itaisha muda wake ndani ya dakika ${ttl}.`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `${firstName}, code yako ya uthibitisho ya Selvix AI Builder: ${params.otpCode}`,
    text,
    html,
    unsubscribeUrl,
    isTransactional: true,
  });
}

export async function sendPasswordChangedEmail(params: {
  toEmail: string;
  fullName: string;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const safeName = escapeHtml(params.fullName || 'Builder');
  const heading = 'Nenosiri Limebadilishwa kwa Usalama';

  const html = renderSelvixBrandedEmailHtml({
    preheader: 'Nenosiri la akaunti yako ya Selvix AI Builder limebadilishwa.',
    heading,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 16px;">Tunakujulisha kuwa nenosiri la akaunti yako ya <strong>Selvix AI Builder</strong> limebadilishwa kikamilifu.</p>
      <div style="margin:20px 0;">
        <a href="${escapeHtml(studioUrl)}" style="display:inline-block;padding:12px 22px;border-radius:11px;background:#2563EB;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">Ingia Kwenye Akaunti Yako</a>
      </div>
      <p style="margin:0;font-size:13px;color:#A8A29E;">Kama hukufanya mabadiliko haya, wasiliana nasi mara moja kupitia ${escapeHtml(domainCfg.supportEmail)}.</p>
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Habari ${params.fullName || 'Builder'},\n\nNenosiri la akaunti yako ya Selvix AI Builder limebadilishwa kikamilifu.\n\nIngia hapa: ${studioUrl}`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: params.toEmail,
    subject: 'Usalama wa Akaunti - Nenosiri lako limebadilishwa',
    text,
    html,
    unsubscribeUrl,
    isTransactional: true,
  });
}

export async function sendAdminMfaOtpEmail(params: {
  toEmail: string;
  otpCode: string;
  expiresMinutes: number;
  ipAddress?: string | null;
  dualChannel?: boolean;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const ttl = Math.max(1, Math.min(30, params.expiresMinutes || 5));
  const digits = params.otpCode.replace(/\D/g, '').slice(0, 6).split('');
  const safeIp = escapeHtml(params.ipAddress || 'unknown');

  const digitBoxesHtml = digits
    .map(
      (d) =>
        `<td style="padding:0 4px;">
          <div style="width:40px;height:48px;line-height:48px;text-align:center;border-radius:10px;background:#22211E;border:1px solid #3F3E39;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:24px;font-weight:700;color:#FFFFFF;">${escapeHtml(d)}</div>
        </td>`
    )
    .join('');

  const heading = 'Admin Security Verification Code';
  const noteText = params.dualChannel
    ? 'Code hii ni ya EMAIL pekee. Utaitumia pamoja na code tofauti iliyotumwa WhatsApp.'
    : 'Tumia code hii kukamilisha kuingia kwenye Admin Console.';

  const html = renderSelvixBrandedEmailHtml({
    preheader: `Admin verification code (expires in ${ttl} min)`,
    heading,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 12px;">Jaribio la kuingia kwenye <strong>Selvix Admin Console</strong> limeanza.</p>
      <p style="margin:0 0 16px;font-size:13px;color:#D6D3D1;">${escapeHtml(noteText)}</p>
      <div style="margin:18px 0;padding:18px 16px;border-radius:14px;background:#1F1E1B;border:1px solid #33312D;text-align:center;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#93C5FD;margin-bottom:12px;">Admin Email OTP</div>
        <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 12px;">
          <tr>${digitBoxesHtml}</tr>
        </table>
        <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:22px;font-weight:700;letter-spacing:4px;color:#FFFFFF;">${escapeHtml(params.otpCode)}</div>
      </div>
      <p style="margin:0 0 8px;font-size:12px;color:#A8A29E;">IP ya ombi: <strong>${safeIp}</strong> · Muda wa mwisho: <strong>dakika ${ttl}</strong>.</p>
      <p style="margin:0;font-size:12px;color:#F87171;">Usimpe mtu yeyote code hii. Kama si wewe uliyejaribu kuingia, badilisha nenosiri lako mara moja.</p>
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Admin verification code: ${params.otpCode}\n\n${noteText}\n\nIP: ${params.ipAddress || 'unknown'}\nExpires in ${ttl} minutes.\nNever share this code with anyone.`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: params.toEmail,
    subject: 'Selvix Admin Security Code',
    text,
    html,
    unsubscribeUrl,
    isTransactional: true,
  });
}

export async function sendSecurityLoginAlertEmail(params: {
  toEmail: string;
  label: string;
  authMethod: string;
  ipAddress?: string | null;
  deviceSummary?: string | null;
  suspicious?: boolean;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const heading = params.suspicious
    ? 'Tahadhari ya Usalama: Jaribio la Kuingia'
    : 'Taarifa ya Kuingia Kwenye Akaunti';
  const safeIp = escapeHtml(params.ipAddress || 'unknown');
  const safeDevice = escapeHtml(params.deviceSummary || 'Unknown device');
  const safeMethod = escapeHtml(params.authMethod);
  const safeLabel = escapeHtml(params.label);
  const timeIso = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  const html = renderSelvixBrandedEmailHtml({
    preheader: heading,
    heading,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 12px;">Kumefanyika tukio la kuingia kwenye <strong>${safeLabel}</strong>:</p>
      <div style="margin:14px 0;padding:14px 16px;border-radius:12px;background:#1F1E1B;border:1px solid ${params.suspicious ? '#7F1D1D' : '#33312D'};font-size:13px;color:#E7E5E4;">
        <div><strong>Njia:</strong> ${safeMethod}</div>
        <div><strong>IP Address:</strong> ${safeIp}</div>
        <div><strong>Kifaa:</strong> ${safeDevice}</div>
        <div><strong>Muda:</strong> ${escapeHtml(timeIso)}</div>
      </div>
      <p style="margin:0;font-size:12px;color:#A8A29E;">Kama hukuwa wewe, tafadhali badilisha nenosiri lako na uwasiliane na timu ya usalama mara moja.</p>
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Tukio la kuingia kwenye ${params.label}\nNjia: ${params.authMethod}\nIP: ${params.ipAddress || 'unknown'}\nKifaa: ${params.deviceSummary || 'Unknown device'}\nMuda: ${timeIso}`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: params.toEmail,
    subject: heading,
    text,
    html,
    unsubscribeUrl,
    isTransactional: true,
  });
}

export async function sendProjectInviteVerificationEmail(params: {
  toEmail: string;
  inviteeName: string;
  ownerName: string;
  ownerEmail: string;
  projectName: string;
  projectDescription?: string;
  role: string;
  verifyUrl: string;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const safeVerifyUrl = sanitizeHttpUrl(params.verifyUrl);
  if (!safeVerifyUrl) {
    return { sent: false, configured: false, provider: 'none', error: 'Invalid verification link.' };
  }

  const roleLabel =
    params.role === 'editor'
      ? 'Can edit'
      : params.role === 'admin'
      ? 'Admin'
      : params.role === 'owner'
      ? 'Owner'
      : 'Can view';

  const heading = `Mwaliko wa Mradi: ${params.projectName}`;
  const html = renderSelvixBrandedEmailHtml({
    preheader: `${params.ownerName} amekualika kwenye mradi "${params.projectName}"`,
    heading,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${escapeHtml(params.inviteeName || params.toEmail)}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${escapeHtml(params.ownerName)}</strong> (${escapeHtml(params.ownerEmail)}) amekualika kushirikiana kwenye mradi mpya wa <strong>${escapeHtml(params.projectName)}</strong> ukiwa na ruhusa ya <strong>${escapeHtml(roleLabel)}</strong>.</p>
      ${
        params.projectDescription
          ? `<div style="margin:14px 0;padding:12px 14px;border-radius:10px;background:#201F1C;border:1px solid #33312C;font-size:13px;color:#E7E5E4;">${escapeHtml(params.projectDescription)}</div>`
          : ''
      }
      <p style="margin:0 0 18px;">Bonyeza kitufe hapa chini kufungua mradi — mradi huu utaonekana moja kwa moja kwenye orodha ya miradi yako utakapoingia:</p>
      <div style="margin:22px 0;">
        <a href="${escapeHtml(safeVerifyUrl)}" style="display:inline-block;padding:12px 24px;border-radius:11px;background:#2563EB;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">Thibitisha &amp; Fungua Mradi &rarr;</a>
      </div>
      <p style="margin:0 0 6px;font-size:12px;color:#A8A29E;">Au nakili kiungo hiki kwenye kivinjari chako:</p>
      <p style="margin:0;font-size:12px;word-break:break-all;color:#60A5FA;">${escapeHtml(safeVerifyUrl)}</p>
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Habari ${params.inviteeName || params.toEmail},\n\n${params.ownerName} (${params.ownerEmail}) amekualika kwenye mradi "${params.projectName}" (${roleLabel}) katika Selvix AI Builder.\n\nFungua mradi hapa:\n${safeVerifyUrl}`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `Mwaliko wa Mradi: ${params.ownerName} amekualika kwenye "${params.projectName}"`,
    text,
    html,
    unsubscribeUrl,
    isTransactional: true,
  });
}

export async function sendProjectInviteAcceptedEmail(params: {
  toEmail: string;
  ownerName: string;
  collaboratorName: string;
  collaboratorEmail: string;
  projectName: string;
  role: string;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const heading = `Mshirika Amejiunga: ${params.projectName}`;

  const html = renderSelvixBrandedEmailHtml({
    preheader: `${params.collaboratorName} amejiunga kwenye mradi "${params.projectName}"`,
    heading,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${escapeHtml(params.ownerName || 'Builder')}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${escapeHtml(params.collaboratorName)}</strong> (${escapeHtml(params.collaboratorEmail)}) amethibitisha mwaliko wako na sasa anashiriki kwenye mradi <strong>${escapeHtml(params.projectName)}</strong> kama <strong>${escapeHtml(params.role)}</strong>.</p>
      <div style="margin:22px 0;">
        <a href="${escapeHtml(studioUrl)}" style="display:inline-block;padding:12px 24px;border-radius:11px;background:#2563EB;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">Fungua Workspace</a>
      </div>
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Habari ${params.ownerName || 'Builder'},\n\n${params.collaboratorName} (${params.collaboratorEmail}) amekubali mwaliko wa mradi "${params.projectName}".\n\nFungua workspace: ${studioUrl}`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `${params.collaboratorName} amejiunga kwenye "${params.projectName}"`,
    text,
    html,
    unsubscribeUrl,
    isTransactional: true,
  });
}

export async function sendDeploymentLiveEmail(params: {
  toEmail: string;
  fullName: string;
  projectName: string;
  liveUrl: string;
  environment?: string;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const safeLiveUrl = sanitizeHttpUrl(params.liveUrl) || studioUrl;
  const heading = `${params.projectName} Iko Hewani Sasa`;

  const html = renderSelvixBrandedEmailHtml({
    preheader: `App yako "${params.projectName}" iko hewani.`,
    heading,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${escapeHtml(params.fullName || 'Builder')}</strong>,</p>
      <p style="margin:0 0 14px;">Hongera, mradi wako <strong>${escapeHtml(params.projectName)}</strong> (${escapeHtml(params.environment || 'production')}) umefanikiwa kuchapishwa na sasa unapatikana mtandaoni.</p>
      <div style="margin:22px 0;">
        <a href="${escapeHtml(safeLiveUrl)}" style="display:inline-block;padding:12px 24px;border-radius:11px;background:#16A34A;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">Tembelea Tovuti Yako Live &rarr;</a>
      </div>
      <p style="margin:0;font-size:12px;word-break:break-all;color:#60A5FA;">${escapeHtml(safeLiveUrl)}</p>
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Habari ${params.fullName || 'Builder'},\n\nMradi wako "${params.projectName}" (${params.environment || 'production'}) sasa uko hewani:\n${safeLiveUrl}`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `Live Sasa: "${params.projectName}" imechapishwa`,
    text,
    html,
    unsubscribeUrl,
    isTransactional: true,
  });
}

export interface PaymentReceiptEmailParams {
  toEmail: string;
  fullName: string;
  planTier: string;
  creditsAdded: number;
  amount: number;
  currency: string;
  reference: string;
  orderId?: string | null;
  providerReference?: string | null;
  providerChannel?: string | null;
  phoneNumber?: string | null;
  paidAt?: Date | string | null;
  paymentMethodLabel?: string | null;
}

function formatReceiptDateTime(paidAt?: Date | string | null): { dateStr: string; timeStr: string } {
  const rawDate = paidAt ? (paidAt instanceof Date ? paidAt : new Date(paidAt)) : new Date();
  const safeDate = Number.isNaN(rawDate.getTime()) ? new Date() : rawDate;
  const dateStr = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Dar_es_Salaam',
  }).format(safeDate);
  const timeStr = `${new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Africa/Dar_es_Salaam',
  }).format(safeDate)} EAT`;
  return { dateStr, timeStr };
}

function formatChannelLabel(channel?: string | null): string {
  const c = (channel ?? '').trim().toUpperCase();
  if (!c) return '';
  if (c.includes('MPESA')) return 'M-Pesa';
  if (c.includes('TIGO') || c.includes('MIXX') || c.includes('YAS')) return 'Mixx by Yas';
  if (c.includes('AIRTEL')) return 'Airtel Money';
  if (c.includes('HALO')) return 'HaloPesa';
  return channel!.trim();
}

export function renderPaymentReceiptEmailHtml(params: PaymentReceiptEmailParams & {
  studioUrl: string;
  supportEmail: string;
  branding: EmailBrandingConfigDTO;
}): string {
  const safeStudioUrl = (sanitizeHttpUrl(params.studioUrl) || 'https://builder.selvixtech.online').replace(/\/+$/, '');
  const logoImgUrl = `${safeStudioUrl}/favicon-96x96.png`;
  const termsUrl = `${safeStudioUrl}/terms`;
  const privacyUrl = `${safeStudioUrl}/privacy`;
  const { dateStr, timeStr } = formatReceiptDateTime(params.paidAt);
  const safeAmount = `${escapeHtml(params.currency.toUpperCase())} ${Number(params.amount || 0).toLocaleString('en-US')}`;
  const methodBase = (params.paymentMethodLabel || 'Selcom Pay · Mobile Money').trim();
  const channelFriendly = formatChannelLabel(params.providerChannel);
  const methodDisplay = channelFriendly && !methodBase.toLowerCase().includes(channelFriendly.toLowerCase())
    ? `${methodBase} (${channelFriendly})`
    : methodBase;

  const receiptRows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'Date', value: dateStr },
    { label: 'Time', value: timeStr },
    { label: 'Customer', value: params.fullName || params.toEmail },
    { label: 'Email', value: params.toEmail },
    { label: 'Plan Activated', value: params.planTier },
    { label: 'Credits Added', value: `+${Number(params.creditsAdded || 0).toLocaleString('en-US')} AI credits` },
    { label: 'Payment Method', value: methodDisplay },
    ...(params.phoneNumber ? [{ label: 'Phone Number', value: params.phoneNumber, mono: true }] : []),
    { label: 'Transaction ID', value: params.reference, mono: true },
    ...(params.orderId ? [{ label: 'Order ID', value: params.orderId, mono: true }] : []),
    ...(params.providerReference ? [{ label: 'Selcom Reference', value: params.providerReference, mono: true }] : []),
    { label: 'Payment Status', value: 'Paid' },
  ];

  const rowsHtml = receiptRows
    .map((row, idx) => {
      const bg = idx % 2 === 0 ? '#FFFFFF' : '#F8FBFF';
      const valFont = row.mono
        ? "font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;"
        : 'font-size:13px;';
      const valueHtml =
        row.label === 'Payment Status'
          ? `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#DBEAFE;color:#0B57D0;font-size:12px;font-weight:700;letter-spacing:0.01em;">Paid</span>`
          : `<span style="${valFont}font-weight:600;color:#0F172A;word-break:break-word;">${escapeHtml(row.value)}</span>`;
      return `<tr>
        <td style="padding:11px 16px;background:${bg};border-bottom:1px solid #E5EEF9;font-size:13px;color:#475569;width:42%;">${escapeHtml(row.label)}</td>
        <td style="padding:11px 16px;background:${bg};border-bottom:1px solid #E5EEF9;text-align:right;">${valueHtml}</td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Payment Receipt - Selvix AI Builder</title>
</head>
<body style="margin:0;padding:0;background:#EFF6FF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#EFF6FF;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#FFFFFF;border-radius:20px;border:1px solid #DBEAFE;overflow:hidden;box-shadow:0 10px 30px rgba(11,87,208,0.08);">
          <!-- Royal Blue Brand Header with Selvix AI Logo (no tick icon) -->
          <tr>
            <td style="background:#0B57D0;background-image:linear-gradient(135deg,#0B57D0 0%,#1D4ED8 100%);padding:26px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <table role="presentation" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="vertical-align:middle;padding-right:12px;">
                          <img src="${escapeHtml(logoImgUrl)}" alt="Selvix AI Builder" width="38" height="38" style="display:block;width:38px;height:38px;border-radius:10px;background:#FFFFFF;border:2px solid rgba(255,255,255,0.4);" />
                        </td>
                        <td style="vertical-align:middle;">
                          <div style="font-size:19px;font-weight:800;letter-spacing:-0.02em;color:#FFFFFF;line-height:1.15;">Selvix AI Builder</div>
                          <div style="font-size:12px;color:#DBEAFE;margin-top:2px;">Official Payment Receipt</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:rgba(255,255,255,0.18);border:1px solid rgba(255,255,255,0.32);color:#FFFFFF;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">Receipt</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Hero Amount Summary -->
          <tr>
            <td style="padding:28px 28px 18px;text-align:center;background:#FFFFFF;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#0B57D0;margin-bottom:6px;">Payment Received</div>
              <div style="font-size:36px;line-height:1.15;font-weight:800;letter-spacing:-0.03em;color:#0F172A;">${safeAmount}</div>
              <p style="margin:12px auto 0;max-width:460px;font-size:14px;line-height:1.6;color:#475569;">
                Hello <strong style="color:#0F172A;">${escapeHtml(params.fullName || 'Builder')}</strong>, your payment for <strong style="color:#0F172A;">${escapeHtml(params.planTier)}</strong> has been processed and your AI credits are ready to use.
              </p>
            </td>
          </tr>

          <!-- Full Receipt Details Table -->
          <tr>
            <td style="padding:4px 28px 22px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #DBEAFE;border-radius:14px;overflow:hidden;border-collapse:separate;border-spacing:0;">
                <tr>
                  <td colspan="2" style="padding:12px 16px;background:#EFF6FF;border-bottom:1px solid #DBEAFE;font-size:12px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#1E40AF;">
                    Receipt Summary
                  </td>
                </tr>
                ${rowsHtml}
                <tr>
                  <td style="padding:14px 16px;background:#EFF6FF;font-size:14px;font-weight:700;color:#0F172A;">Total Paid</td>
                  <td style="padding:14px 16px;background:#EFF6FF;text-align:right;font-size:16px;font-weight:800;color:#0B57D0;">${safeAmount}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- CTA Button -->
          <tr>
            <td style="padding:0 28px 24px;text-align:center;">
              <a href="${escapeHtml(safeStudioUrl)}" style="display:inline-block;padding:13px 30px;border-radius:12px;background:#0B57D0;color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;letter-spacing:0.01em;">Open Your Dashboard</a>
            </td>
          </tr>

          <!-- Warm Thank You / Appreciation Box -->
          <tr>
            <td style="padding:0 28px 26px;">
              <div style="padding:16px 20px;border-radius:14px;background:#F0F6FF;border:1px solid #BFDBFE;text-align:center;">
                <div style="font-size:14px;font-weight:700;color:#1E3A8A;margin-bottom:4px;">Thank you for choosing Selvix AI Builder</div>
                <div style="font-size:13px;line-height:1.55;color:#3B5998;">
                  Asante kwa kuchagua huduma zetu. Congratulations on upgrading your workspace — we are excited to see what you launch next.
                </div>
              </div>
            </td>
          </tr>

          <!-- Light Footer -->
          <tr>
            <td style="padding:20px 28px 26px;background:#F8FBFF;border-top:1px solid #E5EEF9;text-align:center;">
              <p style="margin:0 0 10px;font-size:12px;line-height:1.6;color:#64748B;">
                Keep this email as your official payment receipt. Questions? Contact us at
                <a href="mailto:${escapeHtml(params.supportEmail)}" style="color:#0B57D0;font-weight:600;text-decoration:none;">${escapeHtml(params.supportEmail)}</a>.
              </p>
              <p style="margin:0 0 12px;font-size:12px;">
                <a href="${escapeHtml(termsUrl)}" style="color:#475569;text-decoration:underline;margin:0 10px;">Terms</a>
                <a href="${escapeHtml(privacyUrl)}" style="color:#475569;text-decoration:underline;margin:0 10px;">Privacy</a>
              </p>
              <p style="margin:0 0 12px;font-size:11px;line-height:1.55;color:#94A3B8;">
                <strong style="color:#475569;">${escapeHtml(params.branding.companyName)}</strong><br />
                ${escapeHtml(params.branding.companyAddress)}
              </p>
              <div style="font-size:24px;font-weight:800;letter-spacing:-0.03em;color:#0B57D0;">Selvix</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendPaymentReceiptEmail(
  params: PaymentReceiptEmailParams
): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const { dateStr, timeStr } = formatReceiptDateTime(params.paidAt);
  const amountText = `${params.currency.toUpperCase()} ${Number(params.amount || 0).toLocaleString('en-US')}`;
  const methodBase = (params.paymentMethodLabel || 'Selcom Pay · Mobile Money').trim();
  const channelFriendly = formatChannelLabel(params.providerChannel);
  const methodDisplay = channelFriendly && !methodBase.toLowerCase().includes(channelFriendly.toLowerCase())
    ? `${methodBase} (${channelFriendly})`
    : methodBase;

  const html = renderPaymentReceiptEmailHtml({
    ...params,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
  });

  const textLines = [
    `Selvix AI Builder - Official Payment Receipt`,
    ``,
    `Hello ${params.fullName || 'Builder'},`,
    `Your payment has been received and your plan is now active.`,
    ``,
    `Date: ${dateStr}`,
    `Time: ${timeStr}`,
    `Plan Activated: ${params.planTier}`,
    `Credits Added: +${Number(params.creditsAdded || 0).toLocaleString('en-US')} AI credits`,
    `Amount Paid: ${amountText}`,
    `Payment Method: ${methodDisplay}`,
    ...(params.phoneNumber ? [`Phone Number: ${params.phoneNumber}`] : []),
    `Transaction ID: ${params.reference}`,
    ...(params.orderId ? [`Order ID: ${params.orderId}`] : []),
    ...(params.providerReference ? [`Selcom Reference: ${params.providerReference}`] : []),
    `Status: Paid`,
    ``,
    `Open your dashboard: ${studioUrl}`,
    ``,
    `Thank you for choosing Selvix AI Builder.`,
    `Asante kwa kuchagua huduma zetu.`,
    ``,
    `${branding.companyName} | ${branding.companyAddress}`,
    `Support: ${domainCfg.supportEmail}`,
  ];

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `Payment Receipt - Selvix AI Builder (${params.reference})`,
    text: textLines.join('\n'),
    html,
    unsubscribeUrl,
    isTransactional: true,
  });
}

export async function sendReferralRewardEmail(params: {
  toEmail: string;
  fullName: string;
  creditsEarned: number;
  referredEmail?: string;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const heading = `Umepata +${params.creditsEarned} Credits za Mwaliko`;

  const html = renderSelvixBrandedEmailHtml({
    preheader: `Umepewa zawadi ya +${params.creditsEarned} AI credits.`,
    heading,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${escapeHtml(params.fullName || 'Builder')}</strong>,</p>
      <p style="margin:0 0 14px;">Hongera, mtu uliyemwalika kujiunga na <strong>Selvix AI Builder</strong> ameanza kutumia jukwaa, na umeongezewa <strong>+${params.creditsEarned} AI credits</strong> moja kwa moja kwenye akaunti yako.</p>
      <div style="margin:22px 0;">
        <a href="${escapeHtml(studioUrl)}" style="display:inline-block;padding:12px 24px;border-radius:11px;background:#2563EB;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">Tumia Credits Zako Sasa</a>
      </div>
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Habari ${params.fullName || 'Builder'},\n\nUmepata +${params.creditsEarned} AI credits kutoka kwenye mwaliko wako wa Selvix AI Builder.\n\nTumia credits zako: ${studioUrl}`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `Zawadi ya Mwaliko - Credits za Selvix AI Builder`,
    text,
    html,
    unsubscribeUrl,
    isTransactional: true,
  });
}

export async function sendAdminManualNotificationEmail(params: {
  toEmail: string;
  recipientName?: string;
  subject: string;
  heading: string;
  messageBody: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  studioUrlOverride?: string;
  skipUnsubscribed?: boolean;
}): Promise<EmailSendResult> {
  const emailNorm = params.toEmail.trim().toLowerCase();
  if (params.skipUnsubscribed !== false) {
    const unsubSet = await getUnsubscribedEmailSet();
    if (unsubSet.has(emailNorm)) {
      return {
        sent: false,
        configured: true,
        provider: 'none',
        error: 'Recipient has unsubscribed.',
      };
    }
  }

  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(
    emailNorm,
    params.studioUrlOverride
  );
  const firstName = (params.recipientName || emailNorm.split('@')[0] || 'Builder').trim();
  const formattedBody = params.messageBody
    .replace(/\{name\}/gi, firstName)
    .split(/\n{2,}/)
    .map(
      (para) =>
        `<p style="margin:0 0 14px;">${escapeHtml(para).replace(/\n/g, '<br />')}</p>`
    )
    .join('');

  const safeCtaUrl = params.ctaUrl ? sanitizeHttpUrl(params.ctaUrl) : null;
  const ctaHtml =
    params.ctaLabel && safeCtaUrl
      ? `<div style="margin:22px 0;">
          <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;padding:12px 24px;border-radius:11px;background:#2563EB;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">${escapeHtml(params.ctaLabel)} &rarr;</a>
        </div>`
      : '';

  const heading = params.heading || params.subject;
  const html = renderSelvixBrandedEmailHtml({
    preheader: params.subject,
    heading,
    recipientEmail: emailNorm,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    bannerImageUrl: params.imageUrl,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 14px;">Hey <strong>${escapeHtml(firstName)}</strong>,</p>
      ${formattedBody}
      ${ctaHtml}
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Hey ${firstName},\n\n${params.messageBody.replace(/\{name\}/gi, firstName)}${safeCtaUrl ? `\n\n${params.ctaLabel || 'Open'}: ${safeCtaUrl}` : ''}`,
    recipientEmail: emailNorm,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: emailNorm,
    subject: params.subject,
    text,
    html,
    unsubscribeUrl,
  });
}

export function escapeEmailHtml(value: string): string {
  return escapeHtml(value);
}

export async function sendResendSecurityEmail(params: {
  toEmail: string;
  subject: string;
  preheader: string;
  heading: string;
  bodyHtml: string;
  bodyText: string;
  allowFallback?: boolean;
}): Promise<EmailSendResult> {
  const emailNorm = params.toEmail.trim().toLowerCase();
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(emailNorm);

  const html = renderSelvixBrandedEmailHtml({
    preheader: params.preheader,
    heading: params.heading,
    recipientEmail: emailNorm,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: params.bodyHtml,
  });

  const text = renderSelvixBrandedEmailText({
    heading: params.heading,
    bodyText: params.bodyText,
    recipientEmail: emailNorm,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: emailNorm,
    subject: params.subject,
    text,
    html,
    unsubscribeUrl,
    isTransactional: true,
    preferProvider: 'resend',
    allowFallback: params.allowFallback ?? false,
  });
}
