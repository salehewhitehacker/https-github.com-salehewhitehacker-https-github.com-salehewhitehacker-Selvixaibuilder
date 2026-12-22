let pendingAudioUrl: string | null | undefined;
let unlockListenerAttached = false;

function playBuiltInGentleChime(): boolean {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    const notes = [
      { freq: 659.25, start: 0, dur: 0.16, gain: 0.12 }, // E5
      { freq: 880.0, start: 0.11, dur: 0.24, gain: 0.14 }, // A5
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.03);
    }

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
    return true;
  } catch {
    return false;
  }
}

function attachUnlockListener() {
  if (unlockListenerAttached || typeof window === 'undefined') return;
  unlockListenerAttached = true;

  const unlockHandler = () => {
    unlockListenerAttached = false;
    window.removeEventListener('pointerdown', unlockHandler);
    window.removeEventListener('keydown', unlockHandler);
    if (pendingAudioUrl !== undefined) {
      const targetUrl = pendingAudioUrl;
      pendingAudioUrl = undefined;
      void playNotificationSound(targetUrl, { queueOnAutoplayBlock: false });
    }
  };

  window.addEventListener('pointerdown', unlockHandler, { once: true, passive: true });
  window.addEventListener('keydown', unlockHandler, { once: true, passive: true });
}

/**
 * Plays the admin-uploaded custom ringtone (or falls back to a crisp built-in double chime).
 * Safely handles browser autoplay blocks by queueing playback for the user's next interaction.
 */
export async function playNotificationSound(
  ringtoneUrl?: string | null,
  options?: { queueOnAutoplayBlock?: boolean }
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const shouldQueue = options?.queueOnAutoplayBlock !== false;

  if (ringtoneUrl && ringtoneUrl.trim()) {
    try {
      const audio = new Audio(ringtoneUrl.trim());
      audio.volume = 0.85;
      audio.preload = 'auto';
      await audio.play();
      pendingAudioUrl = undefined;
      return true;
    } catch (err) {
      const name = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
      if (name === 'NotAllowedError' && shouldQueue) {
        pendingAudioUrl = ringtoneUrl.trim();
        attachUnlockListener();
        return false;
      }
      // Fallback to built-in chime if custom file failed to decode/load
      return playBuiltInGentleChime();
    }
  }

  const played = playBuiltInGentleChime();
  if (!played && shouldQueue) {
    pendingAudioUrl = null;
    attachUnlockListener();
  }
  return played;
}

const ALERTED_IDS_STORAGE_PREFIX = 'selvix_notif_alerted_';

export function getAlertedNotificationIds(userUid: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(`${ALERTED_IDS_STORAGE_PREFIX}${userUid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map((v) => String(v)));
  } catch {
    return new Set();
  }
}

export function rememberAlertedNotificationIds(userUid: string, ids: string[]): void {
  try {
    const existing = getAlertedNotificationIds(userUid);
    for (const id of ids) existing.add(id);
    const trimmed = Array.from(existing).slice(-150);
    window.localStorage.setItem(`${ALERTED_IDS_STORAGE_PREFIX}${userUid}`, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}
