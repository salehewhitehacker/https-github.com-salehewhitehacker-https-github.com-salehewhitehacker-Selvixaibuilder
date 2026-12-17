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

function readSmtpConfig(supportEmail: string): SmtpRuntimeConfig | null {
  const host = process.env.SMTP_HOST?.trim() || '';
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_PASS?.trim() || '';
  if (!host || !user || !pass) {
    return null;
  }
  const rawPort = Number(process.env.SMTP_PORT?.trim() || '465');
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 465;
  const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure =
    secureEnv === 'true' ? true : secureEnv === 'false' ? false : port === 465;
  const rawFrom = process.env.SMTP_FROM?.trim() || (user.includes('@') ? user : supportEmail);
  const from = rawFrom.includes('<') ? rawFrom : `Selvix AI Builder <${rawFrom}>`;

  return { host, port, secure, user, pass, from };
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

  const smtp = readSmtpConfig(domainCfg.supportEmail);
  if (smtp) {
    return { configured: true, provider: 'smtp', fromAddress: smtp.from };
  }
  if (tokens.resendKey) {
    return {
      configured: true,
      provider: 'resend',
      fromAddress: `Selvix AI Builder <${domainCfg.supportEmail}>`,
    };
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
  const smtp = readSmtpConfig(domainCfg.supportEmail);
  if (smtp) {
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

      await transporter.sendMail({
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

      return { sent: true, configured: true, provider: 'smtp' };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'SMTP delivery failed.';
      console.error('[Email SMTP Error]', message);
      if (!tokens.resendKey) {
        return { sent: false, configured: true, provider: 'smtp', error: message };
      }
    }
  }

  if (tokens.resendKey) {
    try {
      const fromEmail = process.env.SMTP_FROM?.trim() || domainCfg.supportEmail;
      const from = fromEmail.includes('<') ? fromEmail : `Selvix AI Builder <${fromEmail}>`;
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokens.resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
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
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        return {
          sent: false,
          configured: true,
          provider: 'resend',
          error: `Resend HTTP ${res.status}: ${errBody.slice(0, 180)}`,
        };
      }
      return { sent: true, configured: true, provider: 'resend' };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Resend delivery failed.';
      console.error('[Email Resend Error]', message);
      return { sent: false, configured: true, provider: 'resend', error: message };
    }
  }

  return {
    sent: false,
    configured: false,
    provider: 'none',
    error: 'Email SMTP settings are not configured yet.',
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

export async function sendPaymentReceiptEmail(params: {
  toEmail: string;
  fullName: string;
  planTier: string;
  creditsAdded: number;
  amount: number;
  currency: string;
  reference: string;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const heading = 'Malipo Yamethibitishwa';

  const html = renderSelvixBrandedEmailHtml({
    preheader: `Malipo yamethibitishwa - ${params.creditsAdded} AI credits zimeongezwa.`,
    heading,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${escapeHtml(params.fullName || 'Builder')}</strong>,</p>
      <p style="margin:0 0 16px;">Malipo yako yamethibitishwa kikamilifu. Akaunti yako imeongezewa salio na mpango wako umewashwa:</p>
      <div style="margin:16px 0;padding:16px;border-radius:12px;background:#201F1C;border:1px solid #33312C;font-size:14px;color:#F5F5F4;">
        <div><strong>Mpango:</strong> ${escapeHtml(params.planTier.toUpperCase())}</div>
        <div style="margin-top:6px;"><strong>Salio Lililoongezwa:</strong> +${params.creditsAdded} AI credits</div>
        <div style="margin-top:6px;"><strong>Kiasi:</strong> ${escapeHtml(params.currency)} ${params.amount.toLocaleString()}</div>
        <div style="margin-top:6px;"><strong>Reference:</strong> ${escapeHtml(params.reference)}</div>
      </div>
      <div style="margin:22px 0;">
        <a href="${escapeHtml(studioUrl)}" style="display:inline-block;padding:12px 24px;border-radius:11px;background:#2563EB;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">Endelea Kujenga</a>
      </div>
    `,
  });

  const text = renderSelvixBrandedEmailText({
    heading,
    bodyText: `Habari ${params.fullName || 'Builder'},\n\nMalipo yako (${params.currency} ${params.amount.toLocaleString()}) yamethibitishwa.\nMpango: ${params.planTier.toUpperCase()}\nSalio: +${params.creditsAdded} AI credits\nReference: ${params.reference}\n\nEndelea kujenga: ${studioUrl}`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
  });

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `Risiti ya Malipo - Selvix AI Builder (${params.reference})`,
    text,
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
