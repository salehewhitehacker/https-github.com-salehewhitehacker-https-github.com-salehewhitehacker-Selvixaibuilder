import crypto from 'crypto';
import type { Request } from 'express';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { isPublicSessionValidForUser } from './admin/securityControlService.ts';

const EPHEMERAL_PUBLIC_HMAC_KEY = crypto.randomBytes(32);

function getPublicHmacKey(): Buffer {
  const seed =
    process.env.SESSION_SECRET?.trim() ||
    process.env.ADMIN_ENCRYPTION_KEY?.trim() ||
    process.env.SQL_PASSWORD?.trim() ||
    process.env.GEMINI_API_KEY?.trim();

  if (!seed) return EPHEMERAL_PUBLIC_HMAC_KEY;
  return crypto.createHash('sha256').update(`selvix-public-session-v1:${seed}`).digest();
}

export interface PublicSessionPayload {
  uid: string;
  email: string;
  role: string;
  provider: 'email' | 'github' | 'google' | 'apple';
  iat: number;
  exp: number;
}

export interface GitHubOAuthStatePayload {
  nonce: string;
  origin: string;
  redirectUri: string;
  exp: number;
}

export interface GoogleOAuthStatePayload {
  nonce: string;
  origin: string;
  redirectUri: string;
  target: 'public' | 'admin';
  exp: number;
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', getPublicHmacKey())
    .update(encodedPayload)
    .digest('base64url');
}

function verifySignedToken<T>(token: string): T | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const expectedSig = signPayload(encoded);
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T & {
      exp?: number;
    };
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function issuePublicSessionToken(params: {
  uid: string;
  email: string;
  role: string;
  provider: 'email' | 'github' | 'google' | 'apple';
  ttlMs?: number;
}): string {
  const now = Date.now();
  const payload: PublicSessionPayload = {
    uid: params.uid,
    email: params.email.trim().toLowerCase(),
    role: params.role || 'user',
    provider: params.provider,
    iat: now,
    exp: now + (params.ttlMs ?? 7 * 24 * 60 * 60 * 1000),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifyPublicSessionToken(token: string): PublicSessionPayload | null {
  return verifySignedToken<PublicSessionPayload>(token);
}

export function issueGitHubStateToken(params: {
  origin: string;
  redirectUri: string;
}): string {
  const payload: GitHubOAuthStatePayload = {
    nonce: crypto.randomBytes(16).toString('hex'),
    origin: params.origin,
    redirectUri: params.redirectUri,
    exp: Date.now() + 10 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifyGitHubStateToken(state: string): GitHubOAuthStatePayload | null {
  return verifySignedToken<GitHubOAuthStatePayload>(state);
}

export function issueGoogleStateToken(params: {
  origin: string;
  redirectUri: string;
  target?: 'public' | 'admin';
}): string {
  const payload: GoogleOAuthStatePayload = {
    nonce: crypto.randomBytes(16).toString('hex'),
    origin: params.origin,
    redirectUri: params.redirectUri,
    target: params.target === 'admin' ? 'admin' : 'public',
    exp: Date.now() + 10 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifyGoogleStateToken(state: string): GoogleOAuthStatePayload | null {
  return verifySignedToken<GoogleOAuthStatePayload>(state);
}

export function parseCookieValue(req: Request, cookieName: string): string | null {
  const rawCookie = req.headers.cookie;
  if (!rawCookie) return null;
  const pairs = rawCookie.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === cookieName) {
      try {
        return decodeURIComponent(pair.slice(idx + 1).trim());
      } catch {
        return pair.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

export interface ResolvedPublicIdentity {
  uid: string;
  email: string;
  authSource: 'public_bearer' | 'firebase_bearer' | 'public_cookie';
}

export async function resolveAuthenticatedPublicUser(
  req: Request
): Promise<ResolvedPublicIdentity | null> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      const publicPayload = verifyPublicSessionToken(token);
      if (publicPayload) {
        const valid = await isPublicSessionValidForUser(publicPayload.uid, publicPayload.iat);
        if (!valid) return null;
        return {
          uid: publicPayload.uid,
          email: publicPayload.email,
          authSource: 'public_bearer',
        };
      }
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        if (decoded.uid) {
          const iatMs = typeof decoded.auth_time === 'number' ? decoded.auth_time * 1000 : undefined;
          const valid = await isPublicSessionValidForUser(decoded.uid, iatMs);
          if (!valid) return null;
          return {
            uid: decoded.uid,
            email: (decoded.email ?? '').trim().toLowerCase(),
            authSource: 'firebase_bearer',
          };
        }
      } catch {
        // Invalid bearer token
      }
    }
  }

  const cookieToken = parseCookieValue(req, 'svx_pub_sess');
  if (cookieToken) {
    const payload = verifyPublicSessionToken(cookieToken);
    if (payload) {
      const valid = await isPublicSessionValidForUser(payload.uid, payload.iat);
      if (!valid) return null;
      return {
        uid: payload.uid,
        email: payload.email,
        authSource: 'public_cookie',
      };
    }
  }

  return null;
}
