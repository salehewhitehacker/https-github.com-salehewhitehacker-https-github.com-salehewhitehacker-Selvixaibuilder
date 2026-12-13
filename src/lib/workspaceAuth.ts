import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { auth, formatFirebaseAuthError } from './firebase.ts';
import {
  fetchGoogleUserEmail,
  requestGoogleOAuthAccessToken,
  shouldUseGoogleIdentityPopup,
} from './googleIdentity.ts';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://www.googleapis.com/auth/calendar.readonly',
] as const;

// Security invariant: Google Workspace OAuth access token is kept strictly in memory
// and NEVER persisted to localStorage, sessionStorage, or PostgreSQL.
let cachedAccessToken: string | null = null;
let cachedGoogleEmail: string | null = null;

onAuthStateChanged(auth, (user) => {
  if (!user && !cachedAccessToken) {
    cachedAccessToken = null;
    cachedGoogleEmail = null;
  }
});

export function getInMemoryWorkspaceToken(): string | null {
  return cachedAccessToken;
}

export function getInMemoryWorkspaceEmail(): string | null {
  return cachedGoogleEmail;
}

export function clearInMemoryWorkspaceToken(): void {
  cachedAccessToken = null;
  cachedGoogleEmail = null;
}

export async function connectGoogleWorkspacePopup(): Promise<{
  accessToken: string;
  email: string;
  idToken?: string;
}> {
  if (shouldUseGoogleIdentityPopup()) {
    try {
      const accessToken = await requestGoogleOAuthAccessToken({
        scopes: ['openid', 'email', 'profile', ...WORKSPACE_SCOPES],
        prompt: 'consent select_account',
      });
      const email = await fetchGoogleUserEmail(accessToken);
      cachedAccessToken = accessToken;
      cachedGoogleEmail = email;
      return { accessToken, email };
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err, 'Google Workspace'));
    }
  }

  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
  });

  let result;
  try {
    result = await signInWithPopup(auth, provider);
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err, 'Google Workspace'));
  }
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? '';
  if (!accessToken) {
    throw new Error(
      'Google authorization succeeded, but no Workspace access token was returned. Please retry.'
    );
  }

  const email = result.user.email ?? 'Google Account';
  const idToken = await result.user.getIdToken();

  cachedAccessToken = accessToken;
  cachedGoogleEmail = email;

  return { accessToken, email, idToken };
}

export interface GmailThreadPreview {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

export async function fetchGmailRecentMessages(
  accessToken: string,
  maxResults = 5
): Promise<GmailThreadPreview[]> {
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!listRes.ok) {
    const err = await listRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gmail request failed (${listRes.status}).`);
  }
  const listData = (await listRes.json()) as { messages?: Array<{ id: string }> };
  const ids = (listData.messages ?? []).slice(0, maxResults).map((m) => m.id);
  if (ids.length === 0) return [];

  const details = await Promise.all(
    ids.map(async (id) => {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!msgRes.ok) return null;
      const msg = (await msgRes.json()) as {
        id: string;
        snippet?: string;
        payload?: { headers?: Array<{ name?: string; value?: string }> };
      };
      const headers = msg.payload?.headers ?? [];
      const findHeader = (name: string) =>
        headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? '';
      return {
        id: msg.id,
        subject: findHeader('Subject') || '(No subject)',
        from: findHeader('From') || 'Unknown sender',
        date: findHeader('Date') || '',
        snippet: msg.snippet ?? '',
      } as GmailThreadPreview;
    })
  );

  return details.filter((d): d is GmailThreadPreview => d !== null);
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sendGmailMessage(
  accessToken: string,
  params: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const to = params.to.trim();
  const subject = params.subject.trim() || 'Message from Selvix AI Builder';
  const body = params.body.trim();
  if (!to || !body) {
    throw new Error('Recipient email and message body are required.');
  }

  const mime = [
    `To: ${to}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'MIME-Version: 1.0',
    `Subject: ${subject}`,
    '',
    body,
  ].join('\r\n');

  const raw = encodeBase64Url(mime);
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Failed to send email (${res.status}).`);
  }
  return res.json();
}

export interface DriveFilePreview {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export async function fetchDriveRecentFiles(
  accessToken: string,
  pageSize = 6
): Promise<DriveFilePreview[]> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?pageSize=${pageSize}&orderBy=modifiedTime%20desc&fields=files(id,name,mimeType,modifiedTime,webViewLink)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Google Drive request failed (${res.status}).`);
  }
  const data = (await res.json()) as { files?: DriveFilePreview[] };
  return data.files ?? [];
}

export interface SheetPreviewData {
  spreadsheetId: string;
  title: string;
  sheets: string[];
  rows: string[][];
}

export async function fetchSpreadsheetPreview(
  accessToken: string,
  spreadsheetId: string
): Promise<SheetPreviewData> {
  const cleanId = spreadsheetId.trim();
  if (!cleanId) throw new Error('Spreadsheet ID is required.');

  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}?fields=properties.title,sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!metaRes.ok) {
    const err = await metaRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Google Sheets request failed (${metaRes.status}).`);
  }
  const meta = (await metaRes.json()) as {
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  };
  const sheetTitles = (meta.sheets ?? [])
    .map((s) => s.properties?.title ?? '')
    .filter(Boolean);
  const firstSheet = sheetTitles[0] || 'Sheet1';

  const valRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values/${encodeURIComponent(firstSheet)}!A1:E6`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const valData = valRes.ok ? ((await valRes.json()) as { values?: string[][] }) : { values: [] };

  return {
    spreadsheetId: cleanId,
    title: meta.properties?.title || 'Google Spreadsheet',
    sheets: sheetTitles,
    rows: valData.values ?? [],
  };
}

export interface CalendarEventPreview {
  id: string;
  summary: string;
  start: string;
  location?: string;
  htmlLink?: string;
}

export async function fetchCalendarUpcomingEvents(
  accessToken: string,
  maxResults = 6
): Promise<CalendarEventPreview[]> {
  const timeMin = encodeURIComponent(new Date().toISOString());
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${timeMin}&singleEvents=true&orderBy=startTime&maxResults=${maxResults}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Google Calendar request failed (${res.status}).`);
  }
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      location?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
    }>;
  };
  return (data.items ?? []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || '(Untitled event)',
    start: ev.start?.dateTime || ev.start?.date || '',
    location: ev.location,
    htmlLink: ev.htmlLink,
  }));
}
