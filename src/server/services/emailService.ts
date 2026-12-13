import nodemailer from 'nodemailer';
import { getDecryptedIntegrationTokens } from './admin/platformCatalogService.ts';
import { getEffectiveDomainConfig } from './deployment/domainManagementService.ts';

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
  const from = rawFrom.includes('<') ? rawFrom : `SELVIX AI BUILDER <${rawFrom}>`;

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
      fromAddress: `SELVIX AI BUILDER <${domainCfg.supportEmail}>`,
    };
  }
  return { configured: false, provider: 'none', fromAddress: domainCfg.supportEmail };
}

async function deliverEmail(params: {
  toEmail: string;
  subject: string;
  text: string;
  html: string;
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
      const from = fromEmail.includes('<') ? fromEmail : `SELVIX AI BUILDER <${fromEmail}>`;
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

function buildBrandedShell(params: {
  preheader: string;
  heading: string;
  bodyHtml: string;
  footerSupportEmail: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.heading)}</title>
</head>
<body style="margin:0;padding:0;background:#F4F6FB;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F4F6FB;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#FFFFFF;border-radius:18px;border:1px solid #E2E8F0;overflow:hidden;">
          <tr>
            <td style="background:#0B1F4A;padding:24px 28px;color:#FFFFFF;">
              <div style="font-size:12px;font-weight:700;letter-spacing:1.8px;color:#60A5FA;text-transform:uppercase;">SELVIX AI BUILDER</div>
              <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;font-weight:700;color:#FFFFFF;">${escapeHtml(params.heading)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:15px;line-height:1.6;color:#334155;">
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;">
              Need help? Reply or contact <a href="mailto:${escapeHtml(params.footerSupportEmail)}" style="color:#0B57D0;text-decoration:none;font-weight:600;">${escapeHtml(params.footerSupportEmail)}</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendWelcomeEmail(params: {
  toEmail: string;
  fullName: string;
  loginProvider: 'email' | 'github' | 'google' | 'apple';
  studioUrl?: string;
}): Promise<EmailSendResult> {
  const domainCfg = await getEffectiveDomainConfig().catch(() => ({
    supportEmail: 'support@selvixtech.online',
    studioUrl: 'https://builder.selvixtech.online',
  }));
  const safeStudioUrl = sanitizeHttpUrl(params.studioUrl || domainCfg.studioUrl) || 'https://builder.selvixtech.online';
  const safeName = escapeHtml(params.fullName || 'Builder');
  const providerLabel =
    params.loginProvider === 'github'
      ? 'GitHub'
      : params.loginProvider === 'google'
      ? 'Google'
      : 'Email & Password';

  const html = buildBrandedShell({
    preheader: `Karibu Selvix AI Builder, ${params.fullName}!`,
    heading: `Karibu Selvix AI Builder, ${params.fullName || 'Builder'}!`,
    footerSupportEmail: domainCfg.supportEmail,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 14px;">Akaunti yako ya <strong>Selvix AI Builder</strong> imefunguliwa kikamilifu kupitia <strong>${escapeHtml(providerLabel)}</strong>. Sasa unaweza kuunda tovuti, maduka ya mtandaoni yenye M-Pesa, na mifumo ya biashara kwa dakika chache.</p>
      <div style="margin:22px 0;">
        <a href="${escapeHtml(safeStudioUrl)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#0B57D0;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">Fungua Workspace Yako</a>
      </div>
      <p style="margin:0;font-size:13px;color:#64748B;">Welcome aboard! Start describing your next app inside your Selvix workspace anytime.</p>
    `,
  });

  const text = `Habari ${params.fullName || 'Builder'},\n\nKaribu SELVIX AI BUILDER! Akaunti yako imefunguliwa kikamilifu kupitia ${providerLabel}.\n\nFungua workspace yako hapa: ${safeStudioUrl}\n\nMsaada: ${domainCfg.supportEmail}`;

  return deliverEmail({
    toEmail: params.toEmail,
    subject: 'Karibu SELVIX AI BUILDER — Akaunti yako iko tayari!',
    text,
    html,
  });
}

export async function sendPasswordResetOtpEmail(params: {
  toEmail: string;
  fullName: string;
  otpCode: string;
  expiresMinutes?: number;
}): Promise<EmailSendResult> {
  const domainCfg = await getEffectiveDomainConfig().catch(() => ({
    supportEmail: 'support@selvixtech.online',
  }));
  const ttl = params.expiresMinutes ?? 15;
  const safeName = escapeHtml(params.fullName || 'Builder');
  const safeCode = escapeHtml(params.otpCode);

  const html = buildBrandedShell({
    preheader: `Namba yako ya uthibitisho (OTP) ni ${params.otpCode}`,
    heading: 'Weka Upya Nenosiri (OTP Code)',
    footerSupportEmail: domainCfg.supportEmail,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 16px;">Tumepokea ombi la kubadilisha nenosiri la akaunti yako ya <strong>Selvix AI Builder</strong>. Tumia namba hii ya tarakimu 6 (OTP) kuthibitisha:</p>
      <div style="margin:20px 0;padding:18px;border-radius:14px;background:#F1F5F9;border:1px solid #CBD5E1;text-align:center;">
        <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#0B1F4A;">${safeCode}</span>
      </div>
      <p style="margin:0 0 10px;font-size:13px;color:#475569;">Namba hii itaisha muda wake baada ya <strong>dakika ${ttl}</strong>. Usimpe mtu yeyote namba hii.</p>
      <p style="margin:0;font-size:13px;color:#64748B;">Kama hukuomba kubadilisha nenosiri, puuza barua pepe hii.</p>
    `,
  });

  const text = `Habari ${params.fullName || 'Builder'},\n\nNamba yako ya OTP ya kubadilisha nenosiri katika SELVIX AI BUILDER ni: ${params.otpCode}\nInatumika kwa dakika ${ttl}.\n\nKama hukuomba hili, puuza barua pepe hii.`;

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `${params.otpCode} — Namba ya OTP ya SELVIX AI BUILDER`,
    text,
    html,
  });
}

export async function sendProjectInviteVerificationEmail(params: {
  toEmail: string;
  inviteeName: string;
  ownerName: string;
  ownerEmail: string;
  projectName: string;
  role: string;
  verifyUrl: string;
}): Promise<EmailSendResult> {
  const domainCfg = await getEffectiveDomainConfig().catch(() => ({
    supportEmail: 'support@selvixtech.online',
  }));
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

  const html = buildBrandedShell({
    preheader: `${params.ownerName} amekualika kwenye mradi "${params.projectName}"`,
    heading: 'Mwaliko wa Mradi — Thibitisha Ufikiaji',
    footerSupportEmail: domainCfg.supportEmail,
    bodyHtml: `
      <p style="margin:0 0 14px;">Habari <strong>${escapeHtml(params.inviteeName || params.toEmail)}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${escapeHtml(params.ownerName)}</strong> (${escapeHtml(params.ownerEmail)}) amekualika kushirikiana kwenye mradi wa <strong>${escapeHtml(params.projectName)}</strong> ukiwa na ruhusa ya <strong>${escapeHtml(roleLabel)}</strong>.</p>
      <p style="margin:0 0 18px;">Bonyeza kitufe hapa chini kuthibitisha mwaliko huu ili mradi uonekane moja kwa moja kwenye akaunti yako:</p>
      <div style="margin:22px 0;">
        <a href="${escapeHtml(safeVerifyUrl)}" style="display:inline-block;padding:12px 24px;border-radius:10px;background:#0B57D0;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">Thibitisha &amp; Fungua Mradi</a>
      </div>
      <p style="margin:0 0 8px;font-size:12px;color:#64748B;">Au nakili kiungo hiki kwenye kivinjari chako:</p>
      <p style="margin:0;font-size:12px;word-break:break-all;color:#0B57D0;">${escapeHtml(safeVerifyUrl)}</p>
    `,
  });

  const text = `Habari ${params.inviteeName || params.toEmail},\n\n${params.ownerName} (${params.ownerEmail}) amekualika kwenye mradi "${params.projectName}" (${roleLabel}) katika SELVIX AI BUILDER.\n\nThibitisha mwaliko wako hapa ili uone mradi kwenye akaunti yako:\n${safeVerifyUrl}\n`;

  return deliverEmail({
    toEmail: params.toEmail,
    subject: `Mwaliko: ${params.ownerName} amekualika kwenye "${params.projectName}"`,
    text,
    html,
  });
}
