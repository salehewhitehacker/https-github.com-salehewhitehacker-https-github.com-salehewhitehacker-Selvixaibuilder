import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Globe, Loader2, MapPin, Users } from 'lucide-react';
import {
  fetchGlobalMapConfig,
  fetchGlobalMapData,
  type GlobalMapConfigDTO,
} from '../../services/enterpriseAdminApi.ts';

const SelvixSatelliteMap = lazy(() => import('./SelvixSatelliteMap.tsx'));

interface AdminGlobalMapPanelProps {
  token: string;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export const AdminGlobalMapPanel: React.FC<AdminGlobalMapPanelProps> = ({ token, onNotify }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchGlobalMapData>> | null>(null);
  const [mapConfig, setMapConfig] = useState<GlobalMapConfigDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [mapData, cfg] = await Promise.all([
        fetchGlobalMapData(token),
        fetchGlobalMapConfig(token).catch(() => null),
      ]);
      setData(mapData);
      setMapConfig(cfg);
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

  const selectedCountryRecord =
    selectedCountry === 'ALL' ? null : data.countries.find((c) => c.code === selectedCountry) ?? null;

  const totalUniqueVisitors = filteredCountries.reduce((sum, c) => sum + c.uniqueVisitors, 0);

  return (
    <div className="max-w-7xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Global User Analytics &amp; Map
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real distribution from recorded analytics &amp; registration records ({data.totalCountries} countries · {data.totalEvents.toLocaleString()} events · {totalUniqueVisitors.toLocaleString()} unique visitors).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedCountryRecord && (
            <button
              type="button"
              onClick={() => setSelectedCountry('ALL')}
              className="px-2.5 py-2 rounded-lg border border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[11px] font-semibold text-[#0284C7] dark:text-[#22D3EE] hover:bg-[#22D3EE]/20 transition-colors cursor-pointer"
            >
              Reset Filter
            </button>
          )}
          <select
            value={selectedCountry}
            onChange={(e) => setSelectedCountry(e.target.value)}
            aria-label="Filter global map by country"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B132B] text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">All Countries ({data.countries.length})</option>
            {data.countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.visits.toLocaleString()})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Real Interactive Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] px-4 py-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            Countries Tracked
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {data.totalCountries}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] px-4 py-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            {selectedCountryRecord ? `${selectedCountryRecord.code} Visits` : 'Total Visits'}
          </div>
          <div className="text-xl font-bold text-[#1D4ED8] dark:text-[#22D3EE] tabular-nums mt-0.5">
            {(selectedCountryRecord ? selectedCountryRecord.visits : data.totalEvents).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] px-4 py-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            Unique Visitors
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {totalUniqueVisitors.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] px-4 py-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1">
            <Users className="w-3 h-3 text-[#22D3EE]" />
            <span>Registered Users</span>
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {data.totalRegisteredUsers.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Real Interactive Satellite Map (Lazy-loaded Leaflet + Esri World Imagery) */}
      <div className="space-y-2">
        <Suspense
          fallback={
            <div className="h-[400px] sm:h-[480px] lg:h-[540px] rounded-2xl border border-[#1D4ED8]/35 bg-[#070E21] flex flex-col items-center justify-center gap-2.5 text-xs text-slate-300">
              <Loader2 className="w-5 h-5 animate-spin text-[#22D3EE]" />
              <span>Initializing Leaflet Satellite Engine &amp; Esri World Imagery…</span>
            </div>
          }
        >
          <SelvixSatelliteMap
            token={token}
            countries={data.countries}
            cities={data.cities ?? []}
            selectedCountry={selectedCountry}
            mapConfig={mapConfig}
            onSelectCountry={setSelectedCountry}
          />
        </Suspense>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 px-1">
          <Globe className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
          <span>{data.disclaimer}</span>
        </p>
      </div>

      {/* Rankings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Active Countries Ranking</h2>
            <span className="text-[10px] text-slate-400">Click row to zoom map</span>
          </div>
          {filteredCountries.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">No country records found yet.</div>
          ) : (
            <div className="space-y-2.5">
              {filteredCountries.map((c) => {
                const active = selectedCountry === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setSelectedCountry(active ? 'ALL' : c.code)}
                    className={`w-full text-left rounded-lg px-2.5 py-2 -mx-2.5 space-y-1 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/20 ring-1 ring-[#22D3EE]/40'
                        : 'hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold flex items-center gap-1.5 text-slate-900 dark:text-white">
                        <MapPin className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
                        <span>
                          {c.name} ({c.code})
                        </span>
                      </span>
                      <span className="tabular-nums text-slate-500 dark:text-slate-400">
                        {c.visits.toLocaleString()} visits · {c.uniqueVisitors} unique ({c.sharePct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#1D4ED8] to-[#22D3EE]"
                        style={{ width: `${Math.max(2, c.sharePct)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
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
                  <span className="font-medium text-slate-800 dark:text-slate-200">{r.region}</span>
                  <span className="font-bold tabular-nums text-[#22D3EE]">{r.count} users</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
