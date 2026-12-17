import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import { legalDocuments } from '../../../db/schema.ts';
import type {
  EmailBrandingConfigDTO,
  EmailCampaignRecordDTO,
  SocialMediaLinksDTO,
} from '../../../shared/types/models.ts';

const BRANDING_DOC_ID = '__email_branding_social__';
const CAMPAIGNS_DOC_ID = '__email_campaigns_log__';
const UNSUBSCRIBE_DOC_ID = '__email_unsubscribed__';
const ASSET_DOC_PREFIX = '__email_asset_';

export const DEFAULT_EMAIL_BRANDING: EmailBrandingConfigDTO = {
  companyName: 'Selvix Technology',
  companyAddress: 'Dar es Salaam, Tanzania · https://builder.selvixtech.online',
  footerTagline:
    'Our service and product emails provide updates, security alerts, and reminders about your apps and workspace.',
  verifiedBadgeEnabled: true,
  socialLinks: {
    x: '',
    instagram: '',
    facebook: '',
    youtube: '',
    linkedin: '',
    tiktok: '',
    website: 'https://builder.selvixtech.online',
  },
  updatedBy: null,
  updatedAt: null,
};

function sanitizeSocialUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 320);
  if (!trimmed) return '';
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function normalizeSocialLinks(raw: unknown): SocialMediaLinksDTO {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    x: sanitizeSocialUrl(obj.x),
    instagram: sanitizeSocialUrl(obj.instagram),
    facebook: sanitizeSocialUrl(obj.facebook),
    youtube: sanitizeSocialUrl(obj.youtube),
    linkedin: sanitizeSocialUrl(obj.linkedin),
    tiktok: sanitizeSocialUrl(obj.tiktok),
    website: sanitizeSocialUrl(obj.website),
  };
}

export async function getEmailBrandingConfig(): Promise<EmailBrandingConfigDTO> {
  try {
    const row = await withRlsContext('public', 'public', async (tx) => {
      const rows = await tx
        .select()
        .from(legalDocuments)
        .where(eq(legalDocuments.id, BRANDING_DOC_ID));
      return rows[0] ?? null;
    });

    if (!row?.contentMarkdown) return DEFAULT_EMAIL_BRANDING;
    const parsed = JSON.parse(row.contentMarkdown) as Partial<EmailBrandingConfigDTO>;
    return {
      companyName:
        typeof parsed.companyName === 'string' && parsed.companyName.trim()
          ? parsed.companyName.trim().slice(0, 120)
          : DEFAULT_EMAIL_BRANDING.companyName,
      companyAddress:
        typeof parsed.companyAddress === 'string' && parsed.companyAddress.trim()
          ? parsed.companyAddress.trim().slice(0, 240)
          : DEFAULT_EMAIL_BRANDING.companyAddress,
      footerTagline:
        typeof parsed.footerTagline === 'string' && parsed.footerTagline.trim()
          ? parsed.footerTagline.trim().slice(0, 360)
          : DEFAULT_EMAIL_BRANDING.footerTagline,
      verifiedBadgeEnabled:
        typeof parsed.verifiedBadgeEnabled === 'boolean' ? parsed.verifiedBadgeEnabled : true,
      socialLinks: normalizeSocialLinks(parsed.socialLinks ?? DEFAULT_EMAIL_BRANDING.socialLinks),
      updatedBy: row.updatedBy ?? null,
      updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
    };
  } catch {
    return DEFAULT_EMAIL_BRANDING;
  }
}

export async function saveEmailBrandingConfig(params: {
  input: Partial<EmailBrandingConfigDTO>;
  actorUid: string;
  actorRole: string;
  actorEmail: string;
}): Promise<EmailBrandingConfigDTO> {
  const current = await getEmailBrandingConfig();
  const next: EmailBrandingConfigDTO = {
    companyName:
      typeof params.input.companyName === 'string' && params.input.companyName.trim()
        ? params.input.companyName.trim().slice(0, 120)
        : current.companyName,
    companyAddress:
      typeof params.input.companyAddress === 'string' && params.input.companyAddress.trim()
        ? params.input.companyAddress.trim().slice(0, 240)
        : current.companyAddress,
    footerTagline:
      typeof params.input.footerTagline === 'string' && params.input.footerTagline.trim()
        ? params.input.footerTagline.trim().slice(0, 360)
        : current.footerTagline,
    verifiedBadgeEnabled:
      typeof params.input.verifiedBadgeEnabled === 'boolean'
        ? params.input.verifiedBadgeEnabled
        : current.verifiedBadgeEnabled,
    socialLinks: params.input.socialLinks
      ? normalizeSocialLinks(params.input.socialLinks)
      : current.socialLinks,
  };

  const saved = await withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    const rows = await tx
      .insert(legalDocuments)
      .values({
        id: BRANDING_DOC_ID,
        title: 'Email Branding & Social Links',
        contentMarkdown: JSON.stringify(next),
        updatedBy: params.actorEmail,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: legalDocuments.id,
        set: {
          contentMarkdown: JSON.stringify(next),
          updatedBy: params.actorEmail,
          updatedAt: new Date(),
        },
      })
      .returning();
    return rows[0];
  });

  return {
    ...next,
    updatedBy: saved?.updatedBy ?? params.actorEmail,
    updatedAt: saved?.updatedAt ? saved.updatedAt.toISOString() : new Date().toISOString(),
  };
}

export async function getEmailCampaignHistory(): Promise<EmailCampaignRecordDTO[]> {
  try {
    const row = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(legalDocuments)
        .where(eq(legalDocuments.id, CAMPAIGNS_DOC_ID));
      return rows[0] ?? null;
    });
    if (!row?.contentMarkdown) return [];
    const parsed = JSON.parse(row.contentMarkdown);
    return Array.isArray(parsed) ? (parsed as EmailCampaignRecordDTO[]) : [];
  } catch {
    return [];
  }
}

export async function appendEmailCampaignHistory(params: {
  record: EmailCampaignRecordDTO;
  actorUid: string;
  actorRole: string;
  actorEmail: string;
}): Promise<EmailCampaignRecordDTO[]> {
  const existing = await getEmailCampaignHistory();
  const next = [params.record, ...existing].slice(0, 40);
  await withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    await tx
      .insert(legalDocuments)
      .values({
        id: CAMPAIGNS_DOC_ID,
        title: 'Email Campaign Delivery Log',
        contentMarkdown: JSON.stringify(next),
        updatedBy: params.actorEmail,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: legalDocuments.id,
        set: {
          contentMarkdown: JSON.stringify(next),
          updatedBy: params.actorEmail,
          updatedAt: new Date(),
        },
      });
  });
  return next;
}

const ALLOWED_EMAIL_IMAGE_MIMES = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
]);

export async function saveUploadedEmailImageAsset(params: {
  dataUrlOrBase64: string;
  mimeType?: string;
  actorUid: string;
  actorRole: string;
  actorEmail: string;
}): Promise<{ assetId: string; mimeType: string }> {
  let mimeType = (params.mimeType || '').trim().toLowerCase();
  let base64Body = params.dataUrlOrBase64.trim();

  const dataUrlMatch = base64Body.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase();
    base64Body = dataUrlMatch[2].replace(/\s+/g, '');
  }

  if (!ALLOWED_EMAIL_IMAGE_MIMES.has(mimeType)) {
    throw new Error('Only PNG, JPG, WEBP, or GIF images are supported for email notifications.');
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0 || buffer.length > 2_500_000) {
    throw new Error('Image must be non-empty and under 2.5 MB.');
  }

  const assetId = `${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
  const docId = `${ASSET_DOC_PREFIX}${assetId}`;

  await withRlsContext(params.actorUid, params.actorRole, async (tx) => {
    await tx.insert(legalDocuments).values({
      id: docId,
      title: `Email Asset ${assetId}`,
      contentMarkdown: JSON.stringify({
        mimeType,
        base64: buffer.toString('base64'),
      }),
      updatedBy: params.actorEmail,
      updatedAt: new Date(),
    });
  });

  return { assetId, mimeType };
}

export async function readUploadedEmailImageAsset(
  assetId: string
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const cleanId = assetId.trim();
  if (!/^[a-z0-9_]+$/i.test(cleanId)) return null;
  const docId = `${ASSET_DOC_PREFIX}${cleanId}`;

  try {
    const row = await withRlsContext('public', 'public', async (tx) => {
      const rows = await tx.select().from(legalDocuments).where(eq(legalDocuments.id, docId));
      return rows[0] ?? null;
    });
    if (!row?.contentMarkdown) return null;
    const parsed = JSON.parse(row.contentMarkdown) as { mimeType?: string; base64?: string };
    if (!parsed.mimeType || !parsed.base64) return null;
    return {
      mimeType: parsed.mimeType,
      buffer: Buffer.from(parsed.base64, 'base64'),
    };
  } catch {
    return null;
  }
}

function getUnsubscribeHmacSecret(): string {
  return (
    process.env.SESSION_SECRET?.trim() ||
    process.env.ADMIN_ENCRYPTION_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    'selvix-email-unsubscribe-secret'
  );
}

export function signUnsubscribeToken(email: string): string {
  const normalized = email.trim().toLowerCase();
  return crypto
    .createHmac('sha256', getUnsubscribeHmacSecret())
    .update(`unsub:${normalized}`)
    .digest('base64url');
}

export function verifyUnsubscribeToken(email: string, sig: string): boolean {
  if (!email || !sig) return false;
  const expected = signUnsubscribeToken(email);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function getUnsubscribedEmailSet(): Promise<Set<string>> {
  try {
    const row = await withRlsContext('system', 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(legalDocuments)
        .where(eq(legalDocuments.id, UNSUBSCRIBE_DOC_ID));
      return rows[0] ?? null;
    });
    if (!row?.contentMarkdown) return new Set();
    const parsed = JSON.parse(row.contentMarkdown);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map((e) => String(e).trim().toLowerCase()).filter(Boolean));
  } catch {
    return new Set();
  }
}

export async function addUnsubscribedEmail(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) return;
  const current = await getUnsubscribedEmailSet();
  current.add(normalized);
  const list = Array.from(current).slice(-2000);
  await withRlsContext('system', 'system_auth', async (tx) => {
    await tx
      .insert(legalDocuments)
      .values({
        id: UNSUBSCRIBE_DOC_ID,
        title: 'Unsubscribed Emails',
        contentMarkdown: JSON.stringify(list),
        updatedBy: normalized,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: legalDocuments.id,
        set: {
          contentMarkdown: JSON.stringify(list),
          updatedBy: normalized,
          updatedAt: new Date(),
        },
      });
  });
}
