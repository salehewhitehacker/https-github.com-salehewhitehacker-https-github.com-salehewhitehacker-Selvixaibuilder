import { desc, eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import {
  adminCredentials,
  otpDeliveryLogs,
  securityEvents,
  userRoles,
  users,
} from '../../../db/schema.ts';
import type { PlatformRole } from '../../../shared/types/models.ts';
import {
  escapeEmailHtml,
  sendResendSecurityEmail,
  type EmailSendResult,
} from '../emailService.ts';
import { parseUserAgent } from './enterpriseTelemetryService.ts';

export type SecurityAlertKind =
  | 'new_user_login'
  | 'new_device'
  | 'admin_login'
  | 'security_setting_changed'
  | 'role_changed'
  | 'suspicious_login'
  | 'emergency_lockdown';

export interface SecurityAlertDispatchResult {
  sent: boolean;
  skippedDuplicate?: boolean;
  provider: 'smtp' | 'resend' | 'none';
  recipientMasked: string | null;
  messageId?: string;
  error?: string;
}

const SENSITIVE_KEY_RE =
  /pass|password|token|secret|api_?key|otp|cookie|session|credential|hash|authorization|signature/i;

const DEDUPE_TTL_LOGIN_MS = 90_000; // 90 seconds per (kind, uid/email, ip, browser/os)
const DEDUPE_TTL_SUSPICIOUS_MS = 5 * 60_000; // 5 minutes per (email, ip, reason)
const DEDUPE_TTL_SETTING_MS = 10_000; // 10 seconds per (actor, settingKey)

const dedupeMap = new Map<string, number>();

function checkAndMarkDuplicate(key: string, ttlMs: number): boolean {
  const now = Date.now();
  if (dedupeMap.size > 1200) {
    for (const [k, exp] of dedupeMap.entries()) {
      if (exp <= now) dedupeMap.delete(k);
    }
  }
  const existing = dedupeMap.get(key);
  if (existing && existing > now) {
    return true;
  }
  dedupeMap.set(key, now + ttlMs);
  return false;
}

let cachedRecipient: { emails: string[]; expiresAt: number } | null = null;
const RECIPIENT_CACHE_TTL_MS = 60_000;

export function invalidateSuperAdminRecipientCache(): void {
  cachedRecipient = null;
}

/**
 * Resolves the verified Super Admin (Platform Owner) email address strictly
 * from PostgreSQL (`selvix_user_roles` joined with `users`, falling back to
 * `admin_credentials.owner_email` if the owner user row is not yet synced).
 * Never hardcodes or invents an email address.
 */
export async function getSuperAdminAlertRecipients(): Promise<string[]> {
  const now = Date.now();
  if (cachedRecipient && cachedRecipient.expiresAt > now) {
    return cachedRecipient.emails;
  }

  try {
    const emails = await withRlsContext('system', 'system_auth', async (tx) => {
      const found = new Set<string>();

      const joined = await tx
        .select({ email: users.email, status: users.status })
        .from(userRoles)
        .innerJoin(users, eq(userRoles.userId, users.id))
        .where(eq(userRoles.role, 'super_admin'));

      for (const row of joined) {
        const clean = (row.email || '').trim().toLowerCase();
        if (clean && clean.includes('@') && row.status !== 'suspended') {
          found.add(clean);
        }
      }

      if (found.size === 0) {
        const creds = await tx
          .select({ ownerEmail: adminCredentials.ownerEmail })
          .from(adminCredentials)
          .limit(5);
        for (const c of creds) {
          const clean = (c.ownerEmail || '').trim().toLowerCase();
          if (clean && clean.includes('@')) {
            found.add(clean);
          }
        }
      }

      return Array.from(found);
    });

    cachedRecipient = { emails, expiresAt: now + RECIPIENT_CACHE_TTL_MS };
    return emails;
  } catch (err) {
    console.warn(
      '[Security Alert Email] Failed to resolve super_admin recipient:',
      err instanceof Error ? err.message : err
    );
    return [];
  }
}

export function maskEmailForLog(email: string): string {
  const clean = (email || '').trim().toLowerCase();
  const at = clean.indexOf('@');
  if (at <= 0) return '***';
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  if (local.length <= 2) return `${local[0] ?? '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

function cleanIp(rawIp: string | null | undefined): string {
  const trimmed = (rawIp || '').trim().replace(/^::ffff:/i, '');
  if (!trimmed || trimmed === 'unknown') return 'Unavailable';
  // Allow only valid IPv4/IPv6 characters
  if (!/^[0-9a-fA-F.:]+$/.test(trimmed)) return 'Unavailable';
  return trimmed.slice(0, 64);
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  if (!ip || ip === 'Unavailable') return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === '0.0.0.0' || ip.startsWith('10.')) return true;
  if (ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) return true;
  return false;
}

const geoCache = new Map<string, { label: string; expiresAt: number }>();

async function resolveApproximateLocation(ip: string): Promise<string> {
  if (isPrivateOrLoopbackIp(ip)) {
    return 'Local / Private Network';
  }
  const now = Date.now();
  const cached = geoCache.get(ip);
  if (cached && cached.expiresAt > now) {
    return cached.label;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    let res: Response;
    try {
      res = await fetch(
        `https://ipwho.is/${encodeURIComponent(ip)}?fields=success,city,region,country,country_code`,
        { signal: controller.signal }
      );
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) return 'Unavailable';
    const data = (await res.json()) as {
      success?: boolean;
      city?: string;
      region?: string;
      country?: string;
      country_code?: string;
    };
    if (!data.success) return 'Unavailable';

    const parts = [data.city, data.region, data.country].filter(
      (p): p is string => typeof p === 'string' && p.trim().length > 0
    );
    const label = parts.length > 0 ? parts.join(', ').slice(0, 120) : data.country_code || 'Unavailable';
    geoCache.set(ip, { label, expiresAt: now + 6 * 60 * 60_000 });
    return label;
  } catch {
    return 'Unavailable';
  }
}

function formatDateTimeBothZones(date = new Date()): { eat: string; utc: string } {
  const utc = date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  let eat = utc;
  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Dar_es_Salaam',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
    eat = `${formatted} EAT`;
  } catch {
    eat = utc;
  }
  return { eat, utc };
}

function formatRoleLabel(role: string): string {
  const normalized = (role || 'user').toLowerCase();
  if (normalized === 'super_admin') return 'Super Admin';
  if (normalized === 'admin') return 'Admin';
  if (normalized === 'support') return 'Support';
  return 'User';
}

function sanitizeDetails(details?: Record<string, unknown>): Record<string, unknown> {
  if (!details) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(details)) {
    if (SENSITIVE_KEY_RE.test(key)) continue;
    if (typeof val === 'string') {
      clean[key] = val.slice(0, 180);
    } else if (typeof val === 'number' || typeof val === 'boolean' || val === null) {
      clean[key] = val;
    } else if (Array.isArray(val)) {
      clean[key] = val.slice(0, 10).map((item) => String(item).slice(0, 60));
    }
  }
  return clean;
}

function buildInfoTableHtml(
  accentHex: string,
  badgeLabel: string,
  rows: Array<{ label: string; value: string }>
): string {
  const rowsHtml = rows
    .map(
      (r, idx) => `
      <tr>
        <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#A8A29E;width:36%;vertical-align:top;${idx > 0 ? 'border-top:1px solid #2D2C28;' : ''}">${escapeEmailHtml(r.label)}</td>
        <td style="padding:10px 14px;font-size:13px;font-weight:500;color:#F5F5F4;word-break:break-word;${idx > 0 ? 'border-top:1px solid #2D2C28;' : ''}">${escapeEmailHtml(r.value)}</td>
      </tr>`
    )
    .join('');

  return `
    <div style="margin:0 0 14px;">
      <span style="display:inline-block;padding:4px 10px;border-radius:6px;background:${escapeEmailHtml(accentHex)}22;border:1px solid ${escapeEmailHtml(accentHex)}66;color:${escapeEmailHtml(accentHex)};font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">${escapeEmailHtml(badgeLabel)}</span>
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#1F1E1B;border:1px solid #33312D;border-radius:12px;overflow:hidden;border-collapse:separate;border-spacing:0;">
      ${rowsHtml}
    </table>
  `;
}

async function logAlertDelivery(params: {
  purpose: string;
  recipientEmail: string;
  result: EmailSendResult;
  isTest?: boolean;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await withRlsContext('system', 'system_auth', async (tx) => {
      await tx.insert(otpDeliveryLogs).values({
        provider: params.result.provider === 'resend' ? 'resend' : params.result.provider === 'smtp' ? 'email' : 'resend',
        providerMessageId: params.result.messageId ? params.result.messageId.slice(0, 120) : null,
        destinationMasked: maskEmailForLog(params.recipientEmail),
        purpose: params.purpose.slice(0, 80),
        status: params.result.sent ? 'sent' : 'failed',
        isTest: Boolean(params.isTest),
        errorCode: params.result.sent ? null : params.result.configured ? 'send_failed' : 'not_configured',
        errorSummary: params.result.error ? params.result.error.slice(0, 260) : null,
        callbackPayloadJson: sanitizeDetails({
          provider: params.result.provider,
          ...(params.metadata || {}),
        }),
      });
    });
  } catch (err) {
    console.warn(
      '[Security Alert Email Log Warning]',
      err instanceof Error ? err.message : err
    );
  }
}

async function dispatchToSuperAdmins(params: {
  kind: SecurityAlertKind;
  purpose: string;
  subject: string;
  heading: string;
  preheader: string;
  introText: string;
  accentHex: string;
  badgeLabel: string;
  rows: Array<{ label: string; value: string }>;
  footerNote?: string;
  dedupeKey?: string;
  dedupeTtlMs?: number;
  isTest?: boolean;
  metadata?: Record<string, unknown>;
}): Promise<SecurityAlertDispatchResult> {
  if (
    !params.isTest &&
    params.dedupeKey &&
    checkAndMarkDuplicate(params.dedupeKey, params.dedupeTtlMs ?? DEDUPE_TTL_LOGIN_MS)
  ) {
    return {
      sent: false,
      skippedDuplicate: true,
      provider: 'none',
      recipientMasked: null,
    };
  }

  const recipients = await getSuperAdminAlertRecipients();
  if (recipients.length === 0) {
    await logAlertDelivery({
      purpose: params.purpose,
      recipientEmail: 'unconfigured',
      result: {
        sent: false,
        configured: false,
        provider: 'none',
        error: 'No verified super_admin email address found in database.',
      },
      isTest: params.isTest,
      metadata: params.metadata,
    });
    return {
      sent: false,
      provider: 'none',
      recipientMasked: null,
      error: 'No verified super_admin email address found in database.',
    };
  }

  const bodyHtml = `
    <p style="margin:0 0 16px;">${escapeEmailHtml(params.introText)}</p>
    ${buildInfoTableHtml(params.accentHex, params.badgeLabel, params.rows)}
    <p style="margin:16px 0 0;font-size:12px;line-height:1.55;color:#A8A29E;">${escapeEmailHtml(
      params.footerNote ||
        'This automated alert contains no passwords, session tokens, or secret credentials. Review the Security Center if anything looks unfamiliar.'
    )}</p>
  `;

  const bodyText = [
    params.introText,
    '',
    ...params.rows.map((r) => `${r.label}: ${r.value}`),
    '',
    params.footerNote ||
      'This automated alert contains no passwords, session tokens, or secret credentials.',
  ].join('\n');

  let lastResult: EmailSendResult = {
    sent: false,
    configured: false,
    provider: 'none',
    error: 'No recipients.',
  };
  let anySent = false;

  for (const toEmail of recipients) {
    const res = await sendResendSecurityEmail({
      toEmail,
      subject: params.subject,
      preheader: params.preheader,
      heading: params.heading,
      bodyHtml,
      bodyText,
      allowFallback: true,
    });
    lastResult = res;
    if (res.sent) anySent = true;
    await logAlertDelivery({
      purpose: params.purpose,
      recipientEmail: toEmail,
      result: res,
      isTest: params.isTest,
      metadata: params.metadata,
    });
  }

  return {
    sent: anySent,
    provider: lastResult.provider,
    recipientMasked: maskEmailForLog(recipients[0]),
    messageId: lastResult.messageId,
    ...(anySent ? {} : { error: lastResult.error }),
  };
}

/**
 * Checks whether the given (browser, os) pair is new for a user who has prior login records.
 */
async function detectIsNewDevice(
  userUid: string,
  browser: string,
  os: string
): Promise<boolean> {
  if (!userUid) return false;
  try {
    const recent = await withRlsContext('system', 'system_auth', async (tx) =>
      tx
        .select({
          browser: securityEvents.browser,
          os: securityEvents.os,
        })
        .from(securityEvents)
        .where(eq(securityEvents.userUid, userUid))
        .orderBy(desc(securityEvents.createdAt))
        .limit(12)
    );
    if (recent.length === 0) return false;
    return !recent.some((r) => r.browser === browser && r.os === os);
  } catch {
    return false;
  }
}

/**
 * Sends Super Admin security email(s) for any successful user or admin login:
 * 1. Always sends "SelVix Security Alert — New User Login" (deduplicated).
 * 2. Sends a separate "New Device Detected" email when a previously unseen device/browser is used.
 * 3. Sends a separate "Admin Account Login" email when an admin/support/super_admin signs in.
 *
 * Non-blocking when invoked with `void`. Never exposes credentials or tokens.
 */
export async function notifySuperAdminUserLogin(params: {
  uid: string;
  fullName: string;
  email: string;
  role: PlatformRole | string;
  authMethod: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  isAdminRoute?: boolean;
  isTest?: boolean;
}): Promise<{
  loginAlert: SecurityAlertDispatchResult;
  newDeviceAlert?: SecurityAlertDispatchResult;
  adminLoginAlert?: SecurityAlertDispatchResult;
}> {
  const safeIp = cleanIp(params.ipAddress);
  const device = parseUserAgent(params.userAgent);
  const deviceLabel = `${device.deviceCategory} — ${device.os}`;
  const browserLabel = device.browser;
  const roleLabel = formatRoleLabel(params.role);
  const timestamp = formatDateTimeBothZones(new Date());

  const [location, isNewDevice] = await Promise.all([
    resolveApproximateLocation(safeIp),
    params.isTest ? Promise.resolve(false) : detectIsNewDevice(params.uid, device.browser, device.os),
  ]);

  const baseRows = [
    { label: 'Full Name', value: (params.fullName || 'Unknown').trim().slice(0, 120) },
    { label: 'Registered Email', value: (params.email || 'unknown').trim().toLowerCase().slice(0, 160) },
    { label: 'Assigned Role', value: roleLabel },
    { label: 'Sign-In Method', value: (params.authMethod || 'standard').slice(0, 80) },
    { label: 'Login Date & Time (EAT)', value: timestamp.eat },
    { label: 'Login Date & Time (UTC)', value: timestamp.utc },
    { label: 'Device / OS', value: deviceLabel },
    { label: 'Browser', value: browserLabel },
    { label: 'IP Address', value: safeIp },
    { label: 'Approximate Location', value: location },
  ];

  const dedupeIdentity = `${params.uid || params.email}:${safeIp}:${device.browser}:${device.os}`;

  const loginAlert = await dispatchToSuperAdmins({
    kind: 'new_user_login',
    purpose: 'super_admin_login_alert',
    subject: 'SelVix Security Alert — New User Login',
    heading: 'New User Login Detected',
    preheader: `${params.fullName || params.email} (${roleLabel}) signed in to SelVix AI Builder.`,
    introText: 'A user has successfully signed in to SelVix AI Builder. Here are the verified session details:',
    accentHex: '#3B82F6',
    badgeLabel: params.isTest ? 'Test Login Alert' : 'New User Login',
    rows: baseRows,
    dedupeKey: `login:${dedupeIdentity}`,
    dedupeTtlMs: DEDUPE_TTL_LOGIN_MS,
    isTest: params.isTest,
    metadata: {
      event: 'new_user_login',
      role: params.role,
      authMethod: params.authMethod,
      device: deviceLabel,
      browser: browserLabel,
    },
  });

  let newDeviceAlert: SecurityAlertDispatchResult | undefined;
  if (isNewDevice) {
    newDeviceAlert = await dispatchToSuperAdmins({
      kind: 'new_device',
      purpose: 'super_admin_new_device_alert',
      subject: 'SelVix Security Alert — New Device Detected',
      heading: 'New Device Sign-In Detected',
      preheader: `New device (${deviceLabel} · ${browserLabel}) used by ${params.email}.`,
      introText:
        'A previously unseen device or browser was used to sign in to an existing SelVix AI Builder account:',
      accentHex: '#F59E0B',
      badgeLabel: 'New Device',
      rows: baseRows,
      dedupeKey: `new_device:${dedupeIdentity}`,
      dedupeTtlMs: DEDUPE_TTL_LOGIN_MS,
      metadata: {
        event: 'new_device',
        role: params.role,
        device: deviceLabel,
        browser: browserLabel,
      },
    });
  }

  const normalizedRole = String(params.role || 'user').toLowerCase();
  const isPrivileged =
    params.isAdminRoute ||
    normalizedRole === 'super_admin' ||
    normalizedRole === 'admin' ||
    normalizedRole === 'support';

  let adminLoginAlert: SecurityAlertDispatchResult | undefined;
  if (isPrivileged && !params.isTest) {
    adminLoginAlert = await dispatchToSuperAdmins({
      kind: 'admin_login',
      purpose: 'super_admin_admin_login_alert',
      subject: 'SelVix Security Alert — Admin Account Login',
      heading: 'Privileged Admin Account Login',
      preheader: `${roleLabel} account ${params.email} accessed SelVix.`,
      introText: `A privileged ${roleLabel} account successfully authenticated on SelVix AI Builder:`,
      accentHex: '#06B6D4',
      badgeLabel: 'Admin Login',
      rows: baseRows,
      dedupeKey: `admin_login:${dedupeIdentity}`,
      dedupeTtlMs: DEDUPE_TTL_LOGIN_MS,
      metadata: {
        event: 'admin_login',
        role: params.role,
        authMethod: params.authMethod,
      },
    });
  }

  return { loginAlert, newDeviceAlert, adminLoginAlert };
}

export async function notifySuperAdminSecuritySettingChanged(params: {
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  settingArea: string;
  summary: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  changedFields?: string[];
}): Promise<SecurityAlertDispatchResult> {
  const safeIp = cleanIp(params.ipAddress);
  const device = parseUserAgent(params.userAgent);
  const timestamp = formatDateTimeBothZones(new Date());
  const location = await resolveApproximateLocation(safeIp);

  return dispatchToSuperAdmins({
    kind: 'security_setting_changed',
    purpose: 'super_admin_security_setting_alert',
    subject: 'SelVix Security Alert — Security Setting Changed',
    heading: 'Super Admin Security Setting Changed',
    preheader: `${params.settingArea} updated by ${params.actorEmail}.`,
    introText: 'A security configuration setting was modified inside SelVix Super Admin:',
    accentHex: '#8B5CF6',
    badgeLabel: 'Security Setting Change',
    rows: [
      { label: 'Setting Area', value: params.settingArea.slice(0, 120) },
      { label: 'Summary', value: params.summary.slice(0, 260) },
      ...(params.changedFields && params.changedFields.length > 0
        ? [{ label: 'Updated Fields', value: params.changedFields.slice(0, 15).join(', ') }]
        : []),
      { label: 'Changed By', value: `${params.actorEmail} (${formatRoleLabel(params.actorRole)})` },
      { label: 'Date & Time (EAT)', value: timestamp.eat },
      { label: 'Date & Time (UTC)', value: timestamp.utc },
      { label: 'Device / Browser', value: `${device.deviceCategory} · ${device.os} · ${device.browser}` },
      { label: 'IP Address', value: safeIp },
      { label: 'Approximate Location', value: location },
    ],
    dedupeKey: `setting:${params.actorUid}:${params.settingArea}`,
    dedupeTtlMs: DEDUPE_TTL_SETTING_MS,
    metadata: {
      event: 'security_setting_changed',
      settingArea: params.settingArea,
    },
  });
}

export async function notifySuperAdminRoleChanged(params: {
  actorEmail: string;
  actorRole: string;
  targetEmail: string;
  targetUid: string;
  previousRole: string;
  newRole: string;
  scope?: 'platform_role' | 'enterprise_rbac' | 'custom_permissions';
  ipAddress?: string | null;
  revokedSessions?: number;
}): Promise<SecurityAlertDispatchResult> {
  const safeIp = cleanIp(params.ipAddress);
  const timestamp = formatDateTimeBothZones(new Date());
  const location = await resolveApproximateLocation(safeIp);

  return dispatchToSuperAdmins({
    kind: 'role_changed',
    purpose: 'super_admin_role_change_alert',
    subject: 'SelVix Security Alert — User Role Changed',
    heading: 'User Role / Permission Change',
    preheader: `${params.targetEmail}: ${params.previousRole} → ${params.newRole}`,
    introText: 'A user account role or permission assignment was updated on SelVix AI Builder:',
    accentHex: '#F97316',
    badgeLabel: 'Role Change',
    rows: [
      { label: 'Target Account', value: params.targetEmail || params.targetUid },
      { label: 'Previous Role', value: formatRoleLabel(params.previousRole) },
      { label: 'New Role', value: formatRoleLabel(params.newRole) },
      {
        label: 'Change Scope',
        value:
          params.scope === 'custom_permissions'
            ? 'Custom Permissions'
            : params.scope === 'enterprise_rbac'
              ? 'Enterprise RBAC Profile'
              : 'Platform Access Role',
      },
      { label: 'Sessions Revoked', value: String(params.revokedSessions ?? 0) },
      { label: 'Changed By', value: `${params.actorEmail} (${formatRoleLabel(params.actorRole)})` },
      { label: 'Date & Time (EAT)', value: timestamp.eat },
      { label: 'Date & Time (UTC)', value: timestamp.utc },
      { label: 'IP Address', value: safeIp },
      { label: 'Approximate Location', value: location },
    ],
    dedupeKey: `role:${params.targetUid}:${params.previousRole}:${params.newRole}:${params.scope || 'platform_role'}`,
    dedupeTtlMs: DEDUPE_TTL_SETTING_MS,
    metadata: {
      event: 'role_changed',
      scope: params.scope || 'platform_role',
      previousRole: params.previousRole,
      newRole: params.newRole,
    },
  });
}

export async function notifySuperAdminSuspiciousLogin(params: {
  email?: string | null;
  reason: string;
  authMethod: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  severity?: 'medium' | 'high' | 'critical';
}): Promise<SecurityAlertDispatchResult> {
  const safeIp = cleanIp(params.ipAddress);
  const device = parseUserAgent(params.userAgent);
  const timestamp = formatDateTimeBothZones(new Date());
  const location = await resolveApproximateLocation(safeIp);
  const emailLabel = (params.email || 'unknown').trim().toLowerCase().slice(0, 160);

  return dispatchToSuperAdmins({
    kind: 'suspicious_login',
    purpose: 'super_admin_suspicious_login_alert',
    subject: 'SelVix Security Alert — Suspicious Login Activity',
    heading: 'Suspicious Login Activity Detected',
    preheader: `${params.reason} (${emailLabel} · ${safeIp})`,
    introText:
      'Potentially suspicious authentication activity was detected and logged by SelVix AI Builder:',
    accentHex: '#EF4444',
    badgeLabel: `Suspicious Activity · ${(params.severity || 'high').toUpperCase()}`,
    rows: [
      { label: 'Target Email', value: emailLabel },
      { label: 'Reason', value: params.reason.slice(0, 220) },
      { label: 'Auth Surface', value: params.authMethod.slice(0, 80) },
      { label: 'Date & Time (EAT)', value: timestamp.eat },
      { label: 'Date & Time (UTC)', value: timestamp.utc },
      { label: 'Device / OS', value: `${device.deviceCategory} — ${device.os}` },
      { label: 'Browser', value: device.browser },
      { label: 'IP Address', value: safeIp },
      { label: 'Approximate Location', value: location },
    ],
    footerNote:
      'Repeated failed attempts and unauthorized access tries are automatically rate-limited. Review Security Center if this activity persists.',
    dedupeKey: `suspicious:${emailLabel}:${safeIp}:${params.authMethod}`,
    dedupeTtlMs: DEDUPE_TTL_SUSPICIOUS_MS,
    metadata: {
      event: 'suspicious_login',
      authMethod: params.authMethod,
      severity: params.severity || 'high',
    },
  });
}

export async function notifySuperAdminEmergencyLockdown(params: {
  enabled: boolean;
  actorEmail: string;
  actorRole: string;
  reason?: string;
  revokedSessions: number;
  ipAddress?: string | null;
}): Promise<SecurityAlertDispatchResult> {
  const safeIp = cleanIp(params.ipAddress);
  const timestamp = formatDateTimeBothZones(new Date());
  const location = await resolveApproximateLocation(safeIp);

  return dispatchToSuperAdmins({
    kind: 'emergency_lockdown',
    purpose: 'super_admin_lockdown_alert',
    subject: params.enabled
      ? 'SelVix Security Alert — Emergency Lockdown Activated'
      : 'SelVix Security Alert — Emergency Lockdown Lifted',
    heading: params.enabled ? 'Emergency Lockdown Activated' : 'Emergency Lockdown Lifted',
    preheader: params.enabled
      ? `Activated by ${params.actorEmail}. ${params.revokedSessions} session(s) revoked.`
      : `Lifted by ${params.actorEmail}.`,
    introText: params.enabled
      ? 'EMERGENCY LOCKDOWN has been ACTIVATED on SelVix AI Builder. Non-Super-Admin privileged sessions have been revoked:'
      : 'Emergency Lockdown has been lifted and normal platform operations have resumed:',
    accentHex: params.enabled ? '#DC2626' : '#10B981',
    badgeLabel: params.enabled ? 'Emergency Lockdown ON' : 'Emergency Lockdown OFF',
    rows: [
      { label: 'Lockdown Status', value: params.enabled ? 'ACTIVE' : 'LIFTED' },
      { label: 'Reason', value: (params.reason || 'No reason specified').slice(0, 260) },
      { label: 'Revoked Sessions', value: String(params.revokedSessions) },
      { label: 'Triggered By', value: `${params.actorEmail} (${formatRoleLabel(params.actorRole)})` },
      { label: 'Date & Time (EAT)', value: timestamp.eat },
      { label: 'Date & Time (UTC)', value: timestamp.utc },
      { label: 'IP Address', value: safeIp },
      { label: 'Approximate Location', value: location },
    ],
    metadata: {
      event: 'emergency_lockdown',
      enabled: params.enabled,
      revokedSessions: params.revokedSessions,
    },
  });
}
