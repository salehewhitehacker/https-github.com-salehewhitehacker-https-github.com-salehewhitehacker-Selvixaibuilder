import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  computeSeasonalThemeStatus,
  SELVIX_SEASONAL_TIMEZONE,
  type SeasonalThemeId,
  type SeasonalThemeStatusDTO,
} from '../../shared/config/seasonalThemes.ts';

interface SeasonalThemeContextValue {
  activeThemeId: SeasonalThemeId;
  activeThemeLabel: string | null;
  isChristmas: boolean;
  calendarDate: string;
  timezone: string;
  expiresAtIso: string | null;
  /** True once calibrated against the authoritative server clock */
  serverSynced: boolean;
  refreshSeasonalTheme: () => Promise<void>;
}

const MAX_TIMEOUT_MS = 2_147_000_000; // safe limit below 32-bit signed int max
const RECHECK_INTERVAL_MS = 5 * 60 * 1000; // re-verify every 5 minutes when tab stays open

const initialSnapshot = computeSeasonalThemeStatus(new Date());

const SeasonalThemeContext = createContext<SeasonalThemeContextValue>({
  activeThemeId: initialSnapshot.activeThemeId,
  activeThemeLabel: initialSnapshot.activeThemeLabel,
  isChristmas: initialSnapshot.activeThemeId === 'christmas-2026',
  calendarDate: initialSnapshot.serverCalendarDate,
  timezone: SELVIX_SEASONAL_TIMEZONE,
  expiresAtIso: initialSnapshot.expiresAtIso,
  serverSynced: false,
  refreshSeasonalTheme: async () => {},
});

export const SeasonalThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<SeasonalThemeStatusDTO>(() =>
    computeSeasonalThemeStatus(new Date())
  );
  const [serverSynced, setServerSynced] = useState(false);
  const serverOffsetMsRef = useRef<number>(0);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTransitionTimer = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
  }, []);

  const applyEvaluatedSnapshot = useCallback((next: SeasonalThemeStatusDTO) => {
    setStatus((prev) => {
      if (
        prev.activeThemeId === next.activeThemeId &&
        prev.serverCalendarDate === next.serverCalendarDate &&
        prev.expiresAtIso === next.expiresAtIso
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  const scheduleNextTransition = useCallback(
    (snapshot: SeasonalThemeStatusDTO) => {
      clearTransitionTimer();
      const ms = snapshot.nextTransitionMs;
      if (ms === null || !Number.isFinite(ms)) return;

      // Wake up slightly past the exact boundary (or cap at safe timeout max)
      const waitMs = Math.min(Math.max(ms + 250, 1000), MAX_TIMEOUT_MS);
      transitionTimerRef.current = setTimeout(() => {
        const calibratedNow = new Date(Date.now() + serverOffsetMsRef.current);
        const updated = computeSeasonalThemeStatus(calibratedNow);
        applyEvaluatedSnapshot(updated);
        scheduleNextTransition(updated);
      }, waitMs);
    },
    [applyEvaluatedSnapshot, clearTransitionTimer]
  );

  const syncWithServer = useCallback(async () => {
    try {
      const res = await fetch('/api/public/seasonal-theme', { cache: 'no-store' });
      if (!res.ok) throw new Error('Seasonal theme endpoint unavailable');
      const data = (await res.json()) as SeasonalThemeStatusDTO;
      if (typeof data.serverTimestampMs === 'number' && Number.isFinite(data.serverTimestampMs)) {
        serverOffsetMsRef.current = data.serverTimestampMs - Date.now();
        setServerSynced(true);
      }
      applyEvaluatedSnapshot(data);
      scheduleNextTransition(data);
    } catch {
      // Graceful fallback using calibrated offset (never breaks the app offline)
      const fallback = computeSeasonalThemeStatus(new Date(Date.now() + serverOffsetMsRef.current));
      applyEvaluatedSnapshot(fallback);
      scheduleNextTransition(fallback);
    }
  }, [applyEvaluatedSnapshot, scheduleNextTransition]);

  useEffect(() => {
    void syncWithServer();

    const interval = setInterval(() => {
      const calibratedNow = new Date(Date.now() + serverOffsetMsRef.current);
      const updated = computeSeasonalThemeStatus(calibratedNow);
      applyEvaluatedSnapshot(updated);
      scheduleNextTransition(updated);
    }, RECHECK_INTERVAL_MS);

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void syncWithServer();
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      clearTransitionTimer();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [applyEvaluatedSnapshot, clearTransitionTimer, scheduleNextTransition, syncWithServer]);

  // Reflect active seasonal theme cleanly on <html> for any CSS rules
  useEffect(() => {
    const root = document.documentElement;
    if (status.activeThemeId === 'default') {
      root.removeAttribute('data-seasonal-theme');
    } else {
      root.setAttribute('data-seasonal-theme', status.activeThemeId);
    }
  }, [status.activeThemeId]);

  const value: SeasonalThemeContextValue = {
    activeThemeId: status.activeThemeId,
    activeThemeLabel: status.activeThemeLabel,
    isChristmas: status.activeThemeId === 'christmas-2026',
    calendarDate: status.serverCalendarDate,
    timezone: status.timezone,
    expiresAtIso: status.expiresAtIso,
    serverSynced,
    refreshSeasonalTheme: syncWithServer,
  };

  return (
    <SeasonalThemeContext.Provider value={value}>
      {children}
    </SeasonalThemeContext.Provider>
  );
};

export function useSeasonalTheme(): SeasonalThemeContextValue {
  return useContext(SeasonalThemeContext);
}
