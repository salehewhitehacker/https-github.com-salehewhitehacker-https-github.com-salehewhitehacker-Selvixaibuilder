import React, { useEffect, useState } from 'react';
import { Globe, Loader2, MapPin } from 'lucide-react';
import { fetchGlobalMapData } from '../../services/enterpriseAdminApi.ts';

interface AdminGlobalMapPanelProps {
  token: string;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

// Approximate centroid coordinates (lon/lat) strictly for plotting real DB country codes
const COUNTRY_COORDS: Record<string, [number, number]> = {
  TZ: [34.88, -6.37],
  KE: [37.9, 0.02],
  UG: [32.29, 1.37],
  RW: [29.87, -1.94],
  NG: [8.67, 9.08],
  GH: [-1.02, 7.94],
  ZA: [22.93, -30.55],
  EG: [30.8, 26.82],
  ET: [40.48, 9.14],
  US: [-95.71, 37.09],
  CA: [-106.34, 56.13],
  GB: [-3.43, 55.37],
  DE: [10.45, 51.16],
  FR: [2.21, 46.22],
  NL: [5.29, 52.13],
  IN: [78.96, 20.59],
  AE: [53.84, 23.42],
  BR: [-51.92, -14.23],
  AU: [133.77, -25.27],
  CN: [104.19, 35.86],
  JP: [138.25, 36.2],
  SG: [103.81, 1.35],
};

function project(lon: number, lat: number): { x: number; y: number } {
  const x = ((lon + 180) / 360) * 800;
  const y = ((90 - lat) / 180) * 400;
  return { x, y };
}

export const AdminGlobalMapPanel: React.FC<AdminGlobalMapPanelProps> = ({ token, onNotify }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchGlobalMapData>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetchGlobalMapData(token));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load global analytics.';
      setError(msg);
      onNotify('err', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  if (loading && !data) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#22D3EE]" />
        <span>Loading Global Distribution...</span>
      </div>
    );
  }
  if (error && !data) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-50/70 dark:bg-red-950/20 p-5 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-4">
        <span>{error}</span>
        <button
          type="button"
          onClick={() => void load()}
          className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-400/40 font-semibold hover:bg-red-500/25 shrink-0"
        >
          Retry
        </button>
      </div>
    );
  }
  if (!data) return null;

  const filteredCountries =
    selectedCountry === 'ALL'
      ? data.countries
      : data.countries.filter((c) => c.code === selectedCountry);

  return (
    <div className="max-w-7xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Global User Analytics &amp; Map
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real distribution from recorded analytics &amp; registration records ({data.totalCountries} countries · {data.totalEvents.toLocaleString()} events).
          </p>
        </div>

        <select
          value={selectedCountry}
          onChange={(e) => setSelectedCountry(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B132B] text-xs"
        >
          <option value="ALL">All Countries ({data.countries.length})</option>
          {data.countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} ({c.visits})
            </option>
          ))}
        </select>
      </div>

      {/* Interactive World Coordinate Grid Map */}
      <div className="rounded-2xl border border-[#1D4ED8]/30 bg-[#0B132B] p-4 overflow-hidden">
        <svg viewBox="0 0 800 400" className="w-full h-auto max-h-[380px]">
          <rect width="800" height="400" fill="#070E21" rx="12" />
          {/* Subtle graticule lines */}
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <line key={`v${i}`} x1={i * 100} y1={0} x2={i * 100} y2={400} stroke="rgba(29,78,216,0.16)" />
          ))}
          {[1, 2, 3].map((i) => (
            <line key={`h${i}`} x1={0} y1={i * 100} x2={800} y2={i * 100} stroke="rgba(29,78,216,0.16)" />
          ))}
          {/* Simplified world landmass silhouettes for visual spatial context */}
          <g fill="#162447" stroke="#1D4ED8" strokeOpacity="0.35" strokeWidth="1">
            {/* North America */}
            <path d="M90 60 L230 55 L260 110 L215 170 L175 215 L140 190 L105 140 Z" />
            {/* South America */}
            <path d="M185 218 L245 225 L265 280 L228 355 L195 340 L178 270 Z" />
            {/* Europe */}
            <path d="M365 65 L455 60 L470 115 L425 135 L370 125 Z" />
            {/* Africa */}
            <path d="M372 138 L465 135 L505 190 L482 285 L435 322 L392 270 L368 200 Z" />
            {/* Asia */}
            <path d="M465 55 L685 65 L700 155 L635 205 L545 200 L490 155 Z" />
            {/* Australia */}
            <path d="M625 258 L715 255 L730 315 L650 322 Z" />
          </g>
          {/* Real DB country markers */}
          {filteredCountries.map((c) => {
            const coords = COUNTRY_COORDS[c.code];
            if (!coords) return null;
            const { x, y } = project(coords[0], coords[1]);
            const radius = Math.min(20, Math.max(5, 5 + (c.sharePct / 100) * 28));
            return (
              <g key={c.code}>
                <circle cx={x} cy={y} r={radius + 6} fill="#22D3EE" fillOpacity="0.16" />
                <circle cx={x} cy={y} r={radius} fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.2" />
                <text x={x} y={y - radius - 5} textAnchor="middle" fill="#E2E8F0" fontSize="10" fontWeight="600">
                  {c.code} ({c.visits})
                </text>
              </g>
            );
          })}
        </svg>
        <p className="text-[11px] text-slate-400 mt-2 flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-[#22D3EE]" />
          <span>{data.disclaimer}</span>
        </p>
      </div>

      {/* Rankings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Active Countries Ranking</h2>
          {filteredCountries.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">No country records found yet.</div>
          ) : (
            <div className="space-y-2.5">
              {filteredCountries.map((c) => (
                <div key={c.code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#F59E0B]" />
                      {c.name} ({c.code})
                    </span>
                    <span className="tabular-nums text-slate-500">
                      {c.visits.toLocaleString()} visits · {c.uniqueVisitors} unique ({c.sharePct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-[#1D4ED8] to-[#22D3EE]" style={{ width: `${Math.max(2, c.sharePct)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Registered Users by Region</h2>
          {data.userRegions.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">No region metadata recorded yet.</div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/10">
              {data.userRegions.map((r) => (
                <div key={r.region} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="font-medium">{r.region}</span>
                  <span className="font-bold tabular-nums text-[#F59E0B]">{r.count} users</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
