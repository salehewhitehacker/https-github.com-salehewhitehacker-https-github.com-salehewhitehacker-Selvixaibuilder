import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light';
export type ThemePreference = 'system' | 'light' | 'dark';
export type DashboardBackgroundId =
  | 'aurora'
  | 'horizon'
  | 'prism'
  | 'oceanic'
  | 'amberwave';

const LEGACY_THEME_STORAGE_KEY = 'selvix_theme_mode_v2';
const THEME_PREF_STORAGE_KEY = 'selvix_theme_preference_v1';
const DASHBOARD_BG_STORAGE_KEY = 'selvix_dashboard_bg_v1';

const VALID_BACKGROUNDS = new Set<DashboardBackgroundId>([
  'aurora',
  'horizon',
  'prism',
  'oceanic',
  'amberwave',
]);

export function resolveThemeMode(pref: ThemePreference): ThemeMode {
  // 'system' applies Selvix Dark theme so selecting System switches cleanly to Dark mode
  return pref === 'light' ? 'light' : 'dark';
}

export function useTheme() {
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(() => {
    try {
      const savedPref = localStorage.getItem(THEME_PREF_STORAGE_KEY);
      if (savedPref === 'system' || savedPref === 'light' || savedPref === 'dark') {
        return savedPref;
      }
      const legacy = localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
      if (legacy === 'light' || legacy === 'dark') {
        return legacy;
      }
    } catch {
      // ignore storage errors
    }
    return 'light';
  });

  const [dashboardBackground, setDashboardBackgroundState] = useState<DashboardBackgroundId>(() => {
    try {
      const savedBg = localStorage.getItem(DASHBOARD_BG_STORAGE_KEY) as DashboardBackgroundId | null;
      if (savedBg && VALID_BACKGROUNDS.has(savedBg)) {
        return savedBg;
      }
    } catch {
      // ignore storage errors
    }
    return 'prism';
  });

  const theme: ThemeMode = resolveThemeMode(themePreference);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.colorScheme = theme;

    const themeColorMeta = document.getElementById('selvix-theme-color');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', theme === 'dark' ? '#050B1A' : '#0B1F4A');
    }

    try {
      localStorage.setItem(THEME_PREF_STORAGE_KEY, themePreference);
      localStorage.setItem(LEGACY_THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme, themePreference]);

  useEffect(() => {
    try {
      localStorage.setItem(DASHBOARD_BG_STORAGE_KEY, dashboardBackground);
    } catch {
      // ignore storage errors
    }
  }, [dashboardBackground]);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemePreferenceState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemePreferenceState((prev) => {
      const effective = resolveThemeMode(prev);
      return effective === 'dark' ? 'light' : 'dark';
    });
  }, []);

  const setDashboardBackground = useCallback((next: DashboardBackgroundId) => {
    setDashboardBackgroundState(next);
  }, []);

  return {
    theme,
    themePreference,
    setTheme,
    toggleTheme,
    dashboardBackground,
    setDashboardBackground,
  };
}
