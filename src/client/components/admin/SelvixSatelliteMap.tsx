import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import {
  AlertTriangle,
  Compass,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RefreshCw,
  Tag,
} from 'lucide-react';
import type {
  GlobalMapCityRow,
  GlobalMapConfigDTO,
  GlobalMapCountryRow,
} from '../../services/enterpriseAdminApi.ts';
import {
  QUICK_FOCUS_LOCATIONS,
  resolveCountryCenter,
  resolveRecordedCityCoords,
  WORLD_DEFAULT_CENTER,
} from './geoCoordinates.ts';

export type BasemapMode = 'satellite' | 'streets' | 'hybrid';

interface SelvixSatelliteMapProps {
  token: string;
  countries: GlobalMapCountryRow[];
  cities: GlobalMapCityRow[];
  selectedCountry: string;
  mapConfig: GlobalMapConfigDTO | null;
  onSelectCountry: (code: string) => void;
}

const ESRI_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, CNES/Airbus DS, USDA, USGS, AeroGRID, IGN, and the GIS User Community';
const ESRI_STREETS_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, Esri Japan, METI, TomTom';

const PUBLIC_ESRI_URLS = {
  satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  streets: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
  labels:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
};

function formatDate(raw?: string | null): string | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function buildPopupElement(params: {
  title: string;
  badge: string;
  accuracyNote: string;
  rows: Array<{ label: string; value: string; accent?: 'cyan' | 'blue' | 'slate' }>;
  actionLabel?: string;
  onAction?: () => void;
}): HTMLElement {
  const root = document.createElement('div');
  root.className = 'min-w-[215px] max-w-[260px] text-slate-100 font-sans';

  const header = document.createElement('div');
  header.className = 'flex items-start justify-between gap-2 pb-2 mb-2 border-b border-white/10';

  const titleEl = document.createElement('div');
  titleEl.className = 'text-[13px] font-bold text-white leading-tight';
  titleEl.textContent = params.title;

  const badgeEl = document.createElement('span');
  badgeEl.className =
    'shrink-0 px-1.5 py-0.5 rounded bg-[#1D4ED8]/35 border border-[#22D3EE]/40 text-[9px] font-bold uppercase tracking-wider text-[#22D3EE]';
  badgeEl.textContent = params.badge;

  header.appendChild(titleEl);
  header.appendChild(badgeEl);
  root.appendChild(header);

  const list = document.createElement('div');
  list.className = 'space-y-1.5 text-[11px]';

  for (const row of params.rows) {
    const line = document.createElement('div');
    line.className = 'flex items-center justify-between gap-3';

    const label = document.createElement('span');
    label.className = 'text-slate-400';
    label.textContent = row.label;

    const value = document.createElement('span');
    const colorClass =
      row.accent === 'cyan'
        ? 'text-[#22D3EE] font-bold'
        : row.accent === 'blue'
          ? 'text-blue-300 font-semibold'
          : 'text-slate-100 font-medium';
    value.className = `tabular-nums text-right ${colorClass}`;
    value.textContent = row.value;

    line.appendChild(label);
    line.appendChild(value);
    list.appendChild(line);
  }
  root.appendChild(list);

  const note = document.createElement('div');
  note.className = 'mt-2 pt-1.5 border-t border-white/10 text-[10px] text-slate-400 leading-snug';
  note.textContent = params.accuracyNote;
  root.appendChild(note);

  if (params.actionLabel && params.onAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'mt-2 w-full py-1 px-2 rounded-lg bg-[#1D4ED8] hover:bg-[#2563EB] text-white text-[10px] font-semibold transition-colors cursor-pointer';
    btn.textContent = params.actionLabel;
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      params.onAction?.();
    });
    root.appendChild(btn);
  }

  return root;
}

function createAuthenticatedProxyLayer(
  layer: 'satellite' | 'streets' | 'labels',
  token: string,
  options: L.TileLayerOptions,
  onAuthTileFailure: () => void
): L.TileLayer {
  let failureCount = 0;
  const activeObjectUrls = new Map<HTMLImageElement, string>();

  const ProxyTileLayer = L.TileLayer.extend({
    createTile(coords: L.Coords, done: L.DoneCallback) {
      const tile = document.createElement('img');
      tile.alt = '';
      tile.setAttribute('role', 'presentation');
      if (this.options.crossOrigin || this.options.crossOrigin === '') {
        tile.crossOrigin = this.options.crossOrigin === true ? '' : this.options.crossOrigin;
      }

      const url = `/api/admin/enterprise/map-tiles/${layer}/${coords.z}/${coords.y}/${coords.x}`;
      const controller = new AbortController();

      fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const blob = await res.blob();
          const objectUrl = URL.createObjectURL(blob);
          activeObjectUrls.set(tile, objectUrl);
          tile.onload = () => {
            done(undefined, tile);
          };
          tile.onerror = () => {
            const existing = activeObjectUrls.get(tile);
            if (existing) {
              URL.revokeObjectURL(existing);
              activeObjectUrls.delete(tile);
            }
            done(new Error('Tile decode failed'), tile);
          };
          tile.src = objectUrl;
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          failureCount += 1;
          if (failureCount >= 4) {
            onAuthTileFailure();
          }
          done(err instanceof Error ? err : new Error('Tile failed'), tile);
        });

      (tile as HTMLImageElement & { __abortController?: AbortController }).__abortController =
        controller;
      return tile;
    },
  });

  const instance = new (ProxyTileLayer as unknown as new (
    url: string,
    opts: L.TileLayerOptions
  ) => L.TileLayer)('', options);

  instance.on('tileunload', (ev) => {
    const tile = ev.tile as HTMLImageElement & { __abortController?: AbortController };
    tile.__abortController?.abort();
    const objUrl = activeObjectUrls.get(tile);
    if (objUrl) {
      URL.revokeObjectURL(objUrl);
      activeObjectUrls.delete(tile);
    }
  });

  instance.on('remove', () => {
    for (const objUrl of activeObjectUrls.values()) {
      URL.revokeObjectURL(objUrl);
    }
    activeObjectUrls.clear();
  });

  return instance;
}

export const SelvixSatelliteMap: React.FC<SelvixSatelliteMapProps> = ({
  token,
  countries,
  cities,
  selectedCountry,
  mapConfig,
  onSelectCountry,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const labelsLayerRef = useRef<L.TileLayer | null>(null);
  const clusterLayerRef = useRef<L.MarkerClusterGroup | null>(null);

  const [basemapMode, setBasemapMode] = useState<BasemapMode>('satellite');
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [tilesLoading, setTilesLoading] = useState<boolean>(true);
  const [tileErrorCount, setTileErrorCount] = useState<number>(0);
  const [forcePublicFallback, setForcePublicFallback] = useState<boolean>(false);
  const [layerRevision, setLayerRevision] = useState<number>(0);
  const [currentZoom, setCurrentZoom] = useState<number>(WORLD_DEFAULT_CENTER.zoom);

  const maxNativeZoom = mapConfig?.maxNativeZoom ?? 18;
  const maxZoom = mapConfig?.maxZoom ?? 19;
  const useAuthProxy = Boolean(mapConfig?.hasArcGisKey && !forcePublicFallback && token);

  const filteredCountries = useMemo(
    () => (selectedCountry === 'ALL' ? countries : countries.filter((c) => c.code === selectedCountry)),
    [countries, selectedCountry]
  );

  const filteredCities = useMemo(
    () =>
      selectedCountry === 'ALL'
        ? cities
        : cities.filter((c) => c.countryCode.toUpperCase() === selectedCountry),
    [cities, selectedCountry]
  );

  const unmappedCount = useMemo(
    () => filteredCountries.filter((c) => !resolveCountryCenter(c.code)).length,
    [filteredCountries]
  );

  const mappedCityCount = useMemo(
    () => filteredCities.filter((c) => resolveRecordedCityCoords(c.countryCode, c.city) !== null).length,
    [filteredCities]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [WORLD_DEFAULT_CENTER.lat, WORLD_DEFAULT_CENTER.lng],
      zoom: WORLD_DEFAULT_CENTER.zoom,
      minZoom: 2,
      maxZoom,
      worldCopyJump: true,
      zoomControl: false,
      attributionControl: true,
      preferCanvas: false,
    });

    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>');

    map.on('zoomend', () => {
      setCurrentZoom(map.getZoom());
    });

    const clusterGroup = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 42,
      spiderfyOnMaxZoom: true,
      disableClusteringAtZoom: 10,
      iconCreateFunction: (cluster) => {
        const count = cluster.getChildCount();
        const size = count >= 20 ? 44 : count >= 8 ? 38 : 34;
        return L.divIcon({
          html: `<div class="flex items-center justify-center w-full h-full rounded-full bg-[#1D4ED8]/85 border-2 border-[#22D3EE] text-white font-bold text-[11px] shadow-[0_0_16px_rgba(34,211,238,0.55)] backdrop-blur-sm">${count}</div>`,
          className: 'selvix-cluster-icon',
          iconSize: L.point(size, size),
        });
      },
    });
    clusterGroup.addTo(map);

    mapRef.current = map;
    clusterLayerRef.current = clusterGroup;

    const resizeObserver = new ResizeObserver(() => {
      try {
        map.invalidateSize({ animate: false });
      } catch {
        // Map may already be tearing down
      }
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      clusterLayerRef.current = null;
      baseLayerRef.current = null;
      labelsLayerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [maxZoom]);

  // Swap basemap & optional boundaries/labels overlay
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
      baseLayerRef.current = null;
    }
    if (labelsLayerRef.current) {
      map.removeLayer(labelsLayerRef.current);
      labelsLayerRef.current = null;
    }

    setTilesLoading(true);
    setTileErrorCount(0);

    const activeKind: 'satellite' | 'streets' = basemapMode === 'streets' ? 'streets' : 'satellite';
    const attribution = activeKind === 'streets' ? ESRI_STREETS_ATTRIBUTION : ESRI_ATTRIBUTION;

    const tileOptions: L.TileLayerOptions = {
      maxZoom,
      maxNativeZoom,
      attribution,
      crossOrigin: true,
    };

    const baseLayer =
      useAuthProxy && activeKind === 'satellite'
        ? createAuthenticatedProxyLayer('satellite', token, tileOptions, () => {
            setForcePublicFallback(true);
          })
        : L.tileLayer(PUBLIC_ESRI_URLS[activeKind], tileOptions);

    let pendingErrors = 0;
    baseLayer.on('loading', () => setTilesLoading(true));
    baseLayer.on('load', () => {
      setTilesLoading(false);
    });
    baseLayer.on('tileerror', () => {
      pendingErrors += 1;
      setTileErrorCount(pendingErrors);
      if (pendingErrors >= 6) {
        setTilesLoading(false);
      }
    });

    baseLayer.addTo(map);
    baseLayerRef.current = baseLayer;

    const shouldRenderLabels = basemapMode === 'hybrid' || (basemapMode === 'satellite' && showLabels);
    if (shouldRenderLabels) {
      const labelsLayer = L.tileLayer(PUBLIC_ESRI_URLS.labels, {
        maxZoom,
        maxNativeZoom: 16,
        opacity: 0.9,
        pane: 'overlayPane',
        crossOrigin: true,
      });
      labelsLayer.addTo(map);
      labelsLayerRef.current = labelsLayer;
    }
  }, [basemapMode, showLabels, useAuthProxy, token, maxNativeZoom, maxZoom, layerRevision]);

  // Render real DB markers (countries & real recorded cities only)
  useEffect(() => {
    const clusterGroup = clusterLayerRef.current;
    if (!clusterGroup) return;

    clusterGroup.clearLayers();
    const markers: L.Marker[] = [];

    for (const c of filteredCountries) {
      const center = resolveCountryCenter(c.code);
      if (!center) continue;

      const size = Math.min(34, Math.max(18, Math.round(16 + (c.sharePct / 100) * 20)));
      const icon = L.divIcon({
        className: 'selvix-country-marker',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        html: `<div style="width:${size}px;height:${size}px;" class="relative flex items-center justify-center rounded-full bg-[#1D4ED8]/85 border-2 border-[#22D3EE] shadow-[0_0_16px_rgba(34,211,238,0.65)] transition-transform hover:scale-110"><span class="w-2 h-2 rounded-full bg-[#E0F2FE]"></span></div>`,
      });

      const lastActive = formatDate(c.lastActivityAt);
      const rows = [
        { label: 'Visits', value: c.visits.toLocaleString(), accent: 'cyan' as const },
        { label: 'Unique Visitors', value: c.uniqueVisitors.toLocaleString(), accent: 'blue' as const },
        { label: 'Traffic Share', value: `${c.sharePct}%` },
        ...(lastActive ? [{ label: 'Last Activity', value: lastActive }] : []),
      ];

      const marker = L.marker([center.lat, center.lng], { icon, title: `${c.name} (${c.code})` });
      marker.bindPopup(
        buildPopupElement({
          title: `${c.name} (${c.code})`,
          badge: 'Country',
          rows,
          accuracyNote:
            'Country-level approximate center derived from real analytics records (no street GPS collected).',
          actionLabel: selectedCountry === c.code ? 'Reset to World View' : `Zoom to ${c.name}`,
          onAction: () => {
            if (selectedCountry === c.code) {
              onSelectCountry('ALL');
            } else {
              onSelectCountry(c.code);
            }
          },
        }),
        { maxWidth: 280, closeButton: true }
      );
      markers.push(marker);
    }

    for (const cityRow of filteredCities) {
      const coords = resolveRecordedCityCoords(cityRow.countryCode, cityRow.city);
      if (!coords) continue;

      const icon = L.divIcon({
        className: 'selvix-city-marker',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
        html: `<div style="width:18px;height:18px;" class="flex items-center justify-center rounded-full bg-[#22D3EE]/90 border-2 border-white shadow-[0_0_12px_rgba(34,211,238,0.85)]"><span class="w-1.5 h-1.5 rounded-full bg-[#070E21]"></span></div>`,
      });

      const lastActive = formatDate(cityRow.lastActivityAt);
      const marker = L.marker(coords, {
        icon,
        title: `${cityRow.city}, ${cityRow.countryName}`,
      });
      marker.bindPopup(
        buildPopupElement({
          title: `${cityRow.city}`,
          badge: 'City',
          rows: [
            { label: 'Country', value: `${cityRow.countryName} (${cityRow.countryCode})` },
            { label: 'Security / Auth Events', value: cityRow.events.toLocaleString(), accent: 'cyan' },
            { label: 'Unique Users', value: cityRow.uniqueUsers.toLocaleString(), accent: 'blue' },
            ...(lastActive ? [{ label: 'Last Recorded', value: lastActive }] : []),
          ],
          accuracyNote: 'City-level approximate center from recorded account/security telemetry.',
        }),
        { maxWidth: 280, closeButton: true }
      );
      markers.push(marker);
    }

    if (markers.length > 0) {
      clusterGroup.addLayers(markers);
    }
  }, [filteredCountries, filteredCities, selectedCountry, onSelectCountry]);

  // Auto-zoom when selectedCountry changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectedCountry === 'ALL') {
      map.flyTo([WORLD_DEFAULT_CENTER.lat, WORLD_DEFAULT_CENTER.lng], WORLD_DEFAULT_CENTER.zoom, {
        duration: 0.9,
      });
      return;
    }

    const center = resolveCountryCenter(selectedCountry);
    if (center) {
      map.flyTo([center.lat, center.lng], center.zoom, { duration: 0.95 });
    }
  }, [selectedCountry]);

  // Fullscreen event listener (supports Escape exit)
  useEffect(() => {
    const handleFsChange = () => {
      const active = document.fullscreenElement === wrapperRef.current;
      setIsFullscreen(active);
      setTimeout(() => mapRef.current?.invalidateSize({ animate: false }), 120);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else {
        setIsFullscreen((prev) => !prev);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
    setTimeout(() => mapRef.current?.invalidateSize({ animate: false }), 150);
  }, []);

  const handleZoomIn = () => mapRef.current?.zoomIn();
  const handleZoomOut = () => mapRef.current?.zoomOut();

  const handleQuickFocus = (lat: number, lng: number, zoom: number, id: string) => {
    if (id === 'world' && selectedCountry !== 'ALL') {
      onSelectCountry('ALL');
    }
    mapRef.current?.flyTo([lat, lng], zoom, { duration: 0.85 });
  };

  const handleRetryTiles = () => {
    setTileErrorCount(0);
    setTilesLoading(true);
    setLayerRevision((r) => r + 1);
  };

  return (
    <div
      ref={wrapperRef}
      className={`rounded-2xl border border-[#1D4ED8]/35 bg-[#0B132B] overflow-hidden flex flex-col shadow-[0_18px_50px_rgba(2,6,23,0.45)] ${
        isFullscreen ? 'fixed inset-0 z-[9999] rounded-none border-0' : ''
      }`}
    >
      {/* Map Toolbar */}
      <div className="px-3.5 py-2.5 bg-[#070E21]/95 border-b border-[#1D4ED8]/25 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#0B132B] p-0.5">
            {(['satellite', 'hybrid', 'streets'] as BasemapMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setBasemapMode(mode)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                  basemapMode === mode
                    ? 'bg-[#1D4ED8] text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {basemapMode === 'satellite' && (
            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                showLabels
                  ? 'border-[#22D3EE]/45 bg-[#22D3EE]/15 text-[#22D3EE]'
                  : 'border-white/10 bg-[#0B132B] text-slate-300 hover:text-white'
              }`}
            >
              <Tag className="w-3 h-3" />
              <span>Labels &amp; Borders</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="hidden sm:inline-flex items-center gap-1 pr-1.5 mr-0.5 border-r border-white/10">
            <Compass className="w-3.5 h-3.5 text-[#22D3EE] mr-0.5" />
            {QUICK_FOCUS_LOCATIONS.map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => handleQuickFocus(loc.lat, loc.lng, loc.zoom, loc.id)}
                className="px-2 py-1 rounded-md text-[10px] font-semibold text-slate-300 hover:text-white bg-white/5 hover:bg-[#1D4ED8]/30 border border-white/10 transition-colors cursor-pointer"
              >
                {loc.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRetryTiles}
            title="Reload imagery tiles"
            className="p-1.5 rounded-lg border border-white/10 bg-[#0B132B] text-slate-300 hover:text-[#22D3EE] hover:border-[#22D3EE]/35 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${tilesLoading ? 'animate-spin text-[#22D3EE]' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen map'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 bg-[#0B132B] text-[11px] font-semibold text-slate-200 hover:text-[#22D3EE] hover:border-[#22D3EE]/35 transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Leaflet Satellite Viewport */}
      <div
        className={`relative w-full bg-[#070E21] ${
          isFullscreen ? 'flex-1 min-h-0' : 'h-[400px] sm:h-[480px] lg:h-[540px]'
        } [&_.leaflet-container]:!bg-[#070E21] [&_.leaflet-container]:font-sans [&_.leaflet-popup-content-wrapper]:!bg-[#0B132B] [&_.leaflet-popup-content-wrapper]:!text-slate-100 [&_.leaflet-popup-content-wrapper]:!border [&_.leaflet-popup-content-wrapper]:!border-[#22D3EE]/35 [&_.leaflet-popup-content-wrapper]:!rounded-xl [&_.leaflet-popup-content-wrapper]:!shadow-[0_14px_34px_rgba(2,6,23,0.75)] [&_.leaflet-popup-content]:!my-3 [&_.leaflet-popup-content]:!mx-3.5 [&_.leaflet-popup-tip]:!bg-[#0B132B] [&_.leaflet-popup-close-button]:!text-slate-400 [&_.leaflet-popup-close-button:hover]:!text-white [&_.leaflet-control-attribution]:!bg-[#070E21]/85 [&_.leaflet-control-attribution]:!text-[10px] [&_.leaflet-control-attribution]:!text-slate-300 [&_.leaflet-control-attribution]:!px-2 [&_.leaflet-control-attribution]:!py-0.5 [&_.leaflet-control-attribution_a]:!text-[#22D3EE]`}
      >
        <div ref={containerRef} className="w-full h-full z-0" />

        {/* Custom Zoom Controls */}
        <div className="absolute top-3 right-3 z-[400] flex flex-col rounded-xl border border-[#1D4ED8]/40 bg-[#070E21]/90 backdrop-blur-sm overflow-hidden shadow-lg">
          <button
            type="button"
            onClick={handleZoomIn}
            title="Zoom in"
            className="w-8 h-8 flex items-center justify-center text-slate-200 hover:text-[#22D3EE] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <div className="h-px bg-white/10" />
          <div className="py-0.5 text-center text-[9px] font-bold tabular-nums text-[#22D3EE] bg-[#0B132B]/70 select-none">
            z{currentZoom}
          </div>
          <div className="h-px bg-white/10" />
          <button
            type="button"
            onClick={handleZoomOut}
            title="Zoom out"
            className="w-8 h-8 flex items-center justify-center text-slate-200 hover:text-[#22D3EE] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>

        {/* Loading Indicator */}
        {tilesLoading && (
          <div className="absolute top-3 left-3 z-[400] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#22D3EE]/35 bg-[#070E21]/90 backdrop-blur-sm text-[11px] font-medium text-[#22D3EE] shadow-md pointer-events-none">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Loading Esri imagery…</span>
          </div>
        )}

        {/* Tile Error Recovery Banner */}
        {tileErrorCount >= 4 && (
          <div className="absolute bottom-8 left-3 right-3 sm:right-auto z-[400] max-w-sm rounded-xl border border-amber-400/40 bg-[#070E21]/95 backdrop-blur-sm px-3 py-2 text-[11px] text-amber-200 flex items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">Some satellite tiles failed to load ({tileErrorCount}).</span>
            </div>
            <button
              type="button"
              onClick={handleRetryTiles}
              className="px-2 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 font-semibold shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Compact Legend & Source Footer */}
      <div className="px-3.5 py-2 bg-[#070E21] border-t border-[#1D4ED8]/20 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1D4ED8] border border-[#22D3EE]" />
            <span>Country center</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE] border border-white" />
            <span>Recorded city ({mappedCityCount})</span>
          </span>
          {unmappedCount > 0 && (
            <span className="text-amber-300/90">
              {unmappedCount} {unmappedCount === 1 ? 'code' : 'codes'} without known coordinates
            </span>
          )}
        </div>

        <div className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
          <Layers className="w-3 h-3 text-[#22D3EE]" />
          <span>
            Esri World Imagery ·{' '}
            {useAuthProxy ? 'Authenticated ArcGIS Proxy' : 'ArcGIS Online Raster'} · Max native z{maxNativeZoom}
          </span>
        </div>
      </div>

      {/* Mobile Quick-Focus Strip */}
      <div className="sm:hidden px-3 py-2 bg-[#0B132B] border-t border-white/10 flex items-center gap-1.5 overflow-x-auto">
        {QUICK_FOCUS_LOCATIONS.map((loc) => (
          <button
            key={loc.id}
            type="button"
            onClick={() => handleQuickFocus(loc.lat, loc.lng, loc.zoom, loc.id)}
            className="px-2.5 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap text-slate-200 bg-white/5 hover:bg-[#1D4ED8]/30 border border-white/10 cursor-pointer"
          >
            {loc.label}
          </button>
        ))}
      </div>
    </div>
  );
};

export default SelvixSatelliteMap;
