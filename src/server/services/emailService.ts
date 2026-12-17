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
  const rawFrom = process.env.SMTP_FROM?.trim() || user || supportEmail;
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

  const smtp = readSmtpConfig(domainCfg.supportEmail);
  if (smtp) {
    try {
      const transporter = nodemailer.createTransport({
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
        replyTo: domainCfg.supportEmail,
        subject: params.subject,
        text: params.text,
        html: params.html,
        ...(params.unsubscribeUrl
          ? {
              headers: {
                'List-Unsubscribe': `<${params.unsubscribeUrl}>`,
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
          ...(params.unsubscribeUrl
            ? { headers: { 'List-Unsubscribe': `<${params.unsubscribeUrl}>` } }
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
  structuredMarkupHtml?: string;
}): string {
  const safeStudioUrl = sanitizeHttpUrl(params.studioUrl) || 'https://builder.selvixtech.online';
  const privacyUrl = `${safeStudioUrl.replace(/\/+$/, '')}/privacy`;
  const termsUrl = `${safeStudioUrl.replace(/\/+$/, '')}/terms`;
  const unsubUrl =
    params.unsubscribeUrl ||
    `${safeStudioUrl.replace(/\/+$/, '')}/api/auth/unsubscribe?email=${encodeURIComponent(params.recipientEmail)}&sig=${encodeURIComponent(signUnsubscribeToken(params.recipientEmail))}`;
  const logoImgUrl = `${safeStudioUrl.replace(/\/+$/, '')}/favicon-96x96.png`;
  const safeBanner = params.bannerImageUrl ? sanitizeHttpUrl(params.bannerImageUrl) : null;

  const verifiedTickHtml = params.branding.verifiedBadgeEnabled
    ? `<span title="Verified Sender" style="display:inline-block;vertical-align:middle;margin-left:6px;width:18px;height:18px;line-height:18px;text-align:center;border-radius:999px;background:#3B82F6;color:#FFFFFF;font-size:11px;font-weight:800;">✓</span>`
    : '';

  const socialHtml = buildSocialIconsRowHtml(params.branding);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.heading)}</title>
  ${params.structuredMarkupHtml || ''}
</head>
<body style="margin:0;padding:0;background:#0C0C0B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#F5F5F4;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0C0C0B;padding:24px 12px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#161513;border-radius:20px 20px 0 0;border:1px solid #2A2926;border-bottom:none;overflow:hidden;">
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
              <h1 style="margin:0 0 18px;font-size:26px;line-height:1.22;font-weight:800;letter-spacing:-0.025em;color:#FFFFFF;">${escapeHtml(params.heading)}</h1>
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
              <p style="margin:0 0 20px;font-size:12px;line-height:1.6;color:#A8A29E;">
                We sent this email to <span style="color:#60A5FA;text-decoration:none;">${escapeHtml(params.recipientEmail)}</span> because you have a <strong>Selvix AI Builder</strong> account. ${escapeHtml(params.branding.footerTagline)} You can unsubscribe at any time using the link below.
              </p>

              <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 22px;">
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

          <!-- Signature Giant Cropped Selvix Wordmark -->
          <tr>
            <td style="padding:10px 16px 0;text-align:center;overflow:hidden;max-height:74px;">
              <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:98px;line-height:0.74;font-weight:900;letter-spacing:-0.055em;color:#FFFFFF;user-select:none;">Selvix</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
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
  const studioUrl = sanitizeHttpUrl(explicitStudioUrl || domainCfg.studioUrl) || 'https://builder.selvixtech.online';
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

  const html = renderSelvixBrandedEmailHtml({
    preheader: `Karibu Selvix AI Builder, ${params.fullName || 'Builder'}!`,
    heading: `Karibu Selvix AI Builder, ${params.fullName || 'Builder'}!`,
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
      <p style="margin:0;font-size:13px;color:#A8A29E;">Welcome aboard! Describe what you want to build and launch live anytime.</p>
    `,
  });

  const text = `Habari ${params.fullName || 'Builder'},\n\nKaribu SELVIX AI BUILDER! Akaunti yako imefunguliwa kikamilifu kupitia ${providerLabel}.\n\nFungua workspace yako hapa: ${studioUrl}\nPrivacy: ${studioUrl}/privacy\nMsaada: ${domainCfg.supportEmail}`;

  return deliverEmail({
    toEmail: params.toEmail,
    subject: 'Karibu Selvix AI Builder — Akaunti yako iko tayari!',
    text,
    html,
    unsubscribeUrl,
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
          <div style="width:40px;height:48px;line-height:48px;text-align:center;border-radius:10px;background:#22211E;border:1px solid #3F3E39;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:24px;font-weight:800;color:#FFFFFF;">${escapeHtml(d)}</div>
        </td>`
    )
    .join('');

  const structuredMarkupHtml = `<script type="application/ld+json">
  {
    "@context": "http://schema.org",
    "@type": "EmailMessage",
    "potentialAction": {
      "@type": "ConfirmAction",
      "name": "Copy code ${escapeHtml(params.otpCode)}"
    },
    "description": "Your verification code is ${escapeHtml(params.otpCode)}"
  }
  </script>`;

  const html = renderSelvixBrandedEmailHtml({
    preheader: `${firstName}, here's your PIN ${params.otpCode}`,
    heading: `${firstName}, here's your PIN ${params.otpCode}`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    structuredMarkupHtml,
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi <strong>${safeFirstName}</strong>,</p>
      <p style="margin:0 0 18px;">Enter this code to complete your password reset on <strong>Selvix AI Builder</strong>:</p>
      <div style="margin:18px 0;padding:18px 16px;border-radius:14px;background:#1F1E1B;border:1px solid #33312D;text-align:center;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#93C5FD;margin-bottom:12px;">Verification PIN · Tap or Copy</div>
        <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 12px;">
          <tr>${digitBoxesHtml}</tr>
        </table>
        <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:22px;font-weight:800;letter-spacing:4px;color:#FFFFFF;user-select:all;">${escapeHtml(params.otpCode)}</div>
      </div>
      <p style="margin:0 0 8px;font-size:13px;color:#A8A29E;">Namba hii itaisha muda wake baada ya <strong>dakika ${ttl}</strong>. Usimpe mtu yeyote namba hii.</p>
      <p style="margin:0;font-size:13px;color:#78716C;">If you didn't request this PIN, you can safely ignore this email.</p>
    `,
  });

  const text = `${firstName}, here's your PIN ${params.otpCode}\n\nYour verification code is ${params.otpCode}\n\nEnter this code to complete the reset on SELVIX AI BUILDER (expires in ${ttl} minutes).`;

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `${firstName}, here's your PIN ${params.otpCode}`,
    text,
    html,
    unsubscribeUrl,
  });
}

export async function sendPasswordChangedEmail(params: {
  toEmail: string;
  fullName: string;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);
  const safeName = escapeHtml(params.fullName || 'Builder');

  const html = renderSelvixBrandedEmailHtml({
    preheader: 'Nenosiri la akaunti yako ya Selvix AI Builder limebadilishwa.',
    heading: 'Nenosiri Limebadilishwa kwa Usalama',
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

  const text = `Habari ${params.fullName || 'Builder'},\n\nNenosiri la akaunti yako ya SELVIX AI BUILDER limebadilishwa kikamilifu.\nIngia hapa: ${studioUrl}`;

  return deliverEmail({
    toEmail: params.toEmail,
    subject: 'Usalama wa Akaunti — Nenosiri lako limebadilishwa',
    text,
    html,
    unsubscribeUrl,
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

  const html = renderSelvixBrandedEmailHtml({
    preheader: `${params.ownerName} amekualika kwenye mradi "${params.projectName}"`,
    heading: `Mwaliko wa Mradi: ${params.projectName}`,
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

  const text = `Habari ${params.inviteeName || params.toEmail},\n\n${params.ownerName} (${params.ownerEmail}) amekualika kwenye mradi "${params.projectName}" (${roleLabel}) katika SELVIX AI BUILDER.\n\nFungua na uone mradi moja kwa moja hapa:\n${safeVerifyUrl}\n`;

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `Mwaliko wa Mradi: ${params.ownerName} amekualika kwenye "${params.projectName}"`,
    text,
    html,
    unsubscribeUrl,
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

  const html = renderSelvixBrandedEmailHtml({
    preheader: `${params.collaboratorName} amejiunga kwenye mradi "${params.projectName}"`,
    heading: `Mshirika Amejiunga: ${params.projectName}`,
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

  const text = `Habari ${params.ownerName},\n\n${params.collaboratorName} (${params.collaboratorEmail}) amekubali mwaliko wa mradi "${params.projectName}".\nFungua workspace: ${studioUrl}`;

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `${params.collaboratorName} amejiunga kwenye "${params.projectName}"`,
    text,
    html,
    unsubscribeUrl,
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

  const html = renderSelvixBrandedEmailHtml({
    preheader: `App yako "${params.projectName}" iko hewani!`,
    heading: `${params.projectName} Iko Hewani Sasa!`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${escapeHtml(params.fullName || 'Builder')}</strong>,</p>
      <p style="margin:0 0 14px;">Hongera! Mradi wako <strong>${escapeHtml(params.projectName)}</strong> (${escapeHtml(params.environment || 'production')}) umefanikiwa kuchapishwa na sasa unapatikana mtandaoni.</p>
      <div style="margin:22px 0;">
        <a href="${escapeHtml(safeLiveUrl)}" style="display:inline-block;padding:12px 24px;border-radius:11px;background:#16A34A;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">Tembelea Tovuti Yako Live &rarr;</a>
      </div>
      <p style="margin:0;font-size:12px;word-break:break-all;color:#60A5FA;">${escapeHtml(safeLiveUrl)}</p>
    `,
  });

  const text = `Habari ${params.fullName || 'Builder'},\n\nMradi wako "${params.projectName}" sasa uko hewani: ${safeLiveUrl}`;

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `Live Sasa: "${params.projectName}" imechapishwa!`,
    text,
    html,
    unsubscribeUrl,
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

  const html = renderSelvixBrandedEmailHtml({
    preheader: `Malipo yamethibitishwa — +${params.creditsAdded} AI credits zimeongezwa.`,
    heading: 'Malipo Yamethibitishwa',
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

  const text = `Habari ${params.fullName || 'Builder'},\n\nMalipo yako (${params.currency} ${params.amount}) yamethibitishwa. Mpango: ${params.planTier}, Credits: +${params.creditsAdded}, Ref: ${params.reference}.`;

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `Risiti ya Malipo — +${params.creditsAdded} AI Credits (${params.reference})`,
    text,
    html,
    unsubscribeUrl,
  });
}

export async function sendReferralRewardEmail(params: {
  toEmail: string;
  fullName: string;
  creditsEarned: number;
  referredEmail?: string;
}): Promise<EmailSendResult> {
  const { domainCfg, branding, studioUrl, unsubscribeUrl } = await resolveMailContext(params.toEmail);

  const html = renderSelvixBrandedEmailHtml({
    preheader: `Umepewa zawadi ya +${params.creditsEarned} AI credits!`,
    heading: `Umepata +${params.creditsEarned} Credits za Mwaliko!`,
    recipientEmail: params.toEmail,
    studioUrl,
    supportEmail: domainCfg.supportEmail,
    branding,
    unsubscribeUrl,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${escapeHtml(params.fullName || 'Builder')}</strong>,</p>
      <p style="margin:0 0 14px;">Hongera! Mtu uliyemwalika kujiunga na <strong>Selvix AI Builder</strong> ameanza kutumia jukwaa, na umeongezewa <strong>+${params.creditsEarned} AI credits</strong> moja kwa moja kwenye akaunti yako.</p>
      <div style="margin:22px 0;">
        <a href="${escapeHtml(studioUrl)}" style="display:inline-block;padding:12px 24px;border-radius:11px;background:#2563EB;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">Tumia Credits Zako Sasa</a>
      </div>
    `,
  });

  const text = `Habari ${params.fullName || 'Builder'},\n\nUmepata +${params.creditsEarned} AI credits kutoka kwenye mwaliko wako wa SELVIX AI BUILDER!`;

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `Zawadi ya Mwaliko: Umepokea +${params.creditsEarned} AI Credits!`,
    text,
    html,
    unsubscribeUrl,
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

  const html = renderSelvixBrandedEmailHtml({
    preheader: params.subject,
    heading: params.heading || params.subject,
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

  const text = `Hey ${firstName},\n\n${params.messageBody.replace(/\{name\}/gi, firstName)}${safeCtaUrl ? `\n\n${params.ctaLabel || 'Open'}: ${safeCtaUrl}` : ''}\n\nBest,\nTeam Selvix AI Builder`;

  return deliverEmail({
    toEmail: emailNorm,
    subject: params.subject,
    text,
    html,
    unsubscribeUrl,
  });
}
