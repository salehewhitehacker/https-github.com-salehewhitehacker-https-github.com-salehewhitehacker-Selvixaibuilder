const SESSION_STORAGE_KEY = 'selvix_analytics_session_id';

export function getVisitorSessionId(): string {
  if (typeof window === 'undefined') return 'ssr_session';
  try {
    let sid = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!sid) {
      sid = `sess_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, sid);
    }
    return sid;
  } catch {
    return `sess_${Date.now().toString(36)}`;
  }
}

export async function trackPageView(params: {
  projectId?: string;
  ownerUid?: string;
  pagePath: string;
  source?: string;
  durationSec?: number;
  bounced?: boolean;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        projectId: params.projectId || 'platform',
        ownerUid: params.ownerUid || 'platform',
        sessionId: getVisitorSessionId(),
        eventType: 'page_view',
        pagePath: params.pagePath || '/',
        referrer: document.referrer || '',
        source: params.source,
        durationSec: params.durationSec ?? 85,
        bounced: Boolean(params.bounced),
      }),
    });
  } catch {
    // Ignore transient network failures in telemetry
  }
}

export function startLiveHeartbeat(params: {
  projectId?: string;
  ownerUid?: string;
  pagePath: string;
}): () => void {
  if (typeof window === 'undefined') return () => {};
  const sendHeartbeat = () => {
    fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        projectId: params.projectId || 'platform',
        ownerUid: params.ownerUid || 'platform',
        sessionId: getVisitorSessionId(),
        eventType: 'heartbeat',
        pagePath: params.pagePath || '/',
      }),
    }).catch(() => {});
  };

  sendHeartbeat();
  const id = window.setInterval(sendHeartbeat, 60_000);
  return () => window.clearInterval(id);
}
