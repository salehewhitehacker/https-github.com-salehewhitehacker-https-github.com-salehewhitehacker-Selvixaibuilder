/**
 * Reusable Seasonal Theme Scheduler for SELVIX AI BUILDER.
 * Uses an authoritative timezone (Africa/Dar_es_Salaam, UTC+3) so seasonal themes
 * activate and expire strictly by calendar date across all users.
 *
 * To schedule future seasonal themes (e.g. New Year, Christmas 2027, Eid, etc.),
 * add an entry to SEASONAL_THEMES below — no UI redesign is required.
 */

export type SeasonalThemeId = 'christmas-2026' | 'default';

export interface SeasonalThemeConfig {
  id: Exclude<SeasonalThemeId, 'default'>;
  label: string;
  /** Inclusive start date in YYYY-MM-DD format within SELVIX_SEASONAL_TIMEZONE */
  startDate: string;
  /** Inclusive end date in YYYY-MM-DD format within SELVIX_SEASONAL_TIMEZONE */
  endDate: string;
  /** Higher priority wins when two schedules overlap */
  priority: number;
  tagline?: string;
}

export const SELVIX_SEASONAL_TIMEZONE = 'Africa/Dar_es_Salaam';
const DAR_ES_SALAAM_OFFSET_MS = 3 * 60 * 60 * 1000; // EAT is permanently UTC+3 (no DST)

export const SEASONAL_THEMES: SeasonalThemeConfig[] = [
  {
    id: 'christmas-2026',
    label: 'Special Christmas Update 2026',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    priority: 100,
    tagline: 'Build. Create. Innovate this Christmas Season.',
  },
];

/**
 * Formats a Date as YYYY-MM-DD in the given IANA timezone.
 */
export function formatCalendarDateInTimeZone(
  date: Date,
  timeZone: string = SELVIX_SEASONAL_TIMEZONE
): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Adds whole calendar days to a YYYY-MM-DD date string safely in UTC.
 */
export function addCalendarDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Converts a YYYY-MM-DD midnight date in Africa/Dar_es_Salaam (UTC+3) to epoch ms.
 */
export function darEsSalaamMidnightToUtcMs(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1, 0, 0, 0, 0) - DAR_ES_SALAAM_OFFSET_MS;
}

/**
 * Returns the active seasonal theme config for the supplied instant, or null
 * when the Default Selvix Theme should be active.
 */
export function resolveActiveSeasonalTheme(
  now: Date = new Date(),
  timeZone: string = SELVIX_SEASONAL_TIMEZONE,
  schedules: SeasonalThemeConfig[] = SEASONAL_THEMES
): SeasonalThemeConfig | null {
  const today = formatCalendarDateInTimeZone(now, timeZone);

  const active = schedules
    .filter((item) => today >= item.startDate && today <= item.endDate)
    .sort((a, b) => b.priority - a.priority);

  return active[0] ?? null;
}

export interface SeasonalThemeStatusDTO {
  activeThemeId: SeasonalThemeId;
  activeThemeLabel: string | null;
  timezone: string;
  serverCalendarDate: string;
  serverTimestampMs: number;
  /** ISO-8601 expiration instant in EAT (+03:00), or null when default theme is active */
  expiresAtIso: string | null;
  /** Milliseconds until the next scheduled theme start or expiration transition */
  nextTransitionMs: number | null;
}

/**
 * Computes the next transition boundary (start or expiration midnight) in ms
 * from `now` in Africa/Dar_es_Salaam timezone.
 */
export function getNextSeasonalTransition(
  now: Date = new Date(),
  schedules: SeasonalThemeConfig[] = SEASONAL_THEMES
): { transitionAtMs: number; transitionAtIso: string } | null {
  const nowMs = now.getTime();
  const candidates: Array<{ ms: number; ymd: string }> = [];

  for (const s of schedules) {
    const startMs = darEsSalaamMidnightToUtcMs(s.startDate);
    if (startMs > nowMs) {
      candidates.push({ ms: startMs, ymd: s.startDate });
    }
    const expireDay = addCalendarDays(s.endDate, 1);
    const expireMs = darEsSalaamMidnightToUtcMs(expireDay);
    if (expireMs > nowMs) {
      candidates.push({ ms: expireMs, ymd: expireDay });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.ms - b.ms);
  const next = candidates[0];
  return {
    transitionAtMs: next.ms,
    transitionAtIso: `${next.ymd}T00:00:00+03:00`,
  };
}

/**
 * Builds the full seasonal theme status snapshot for a given server Date.
 */
export function computeSeasonalThemeStatus(
  now: Date = new Date(),
  timeZone: string = SELVIX_SEASONAL_TIMEZONE,
  schedules: SeasonalThemeConfig[] = SEASONAL_THEMES
): SeasonalThemeStatusDTO {
  const active = resolveActiveSeasonalTheme(now, timeZone, schedules);
  const calendarDate = formatCalendarDateInTimeZone(now, timeZone);
  const next = getNextSeasonalTransition(now, schedules);
  const expireDay = active ? addCalendarDays(active.endDate, 1) : null;

  return {
    activeThemeId: active ? active.id : 'default',
    activeThemeLabel: active ? active.label : null,
    timezone: timeZone,
    serverCalendarDate: calendarDate,
    serverTimestampMs: now.getTime(),
    expiresAtIso: expireDay ? `${expireDay}T00:00:00+03:00` : null,
    nextTransitionMs: next ? Math.max(0, next.transitionAtMs - now.getTime()) : null,
  };
}
