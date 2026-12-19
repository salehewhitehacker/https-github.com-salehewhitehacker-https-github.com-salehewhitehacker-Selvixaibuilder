import { useCallback, useEffect, useState } from 'react';
import type {
  DatabaseTargetId,
  ProjectStackId,
  StackStudioLogosConfigDTO,
} from '../../shared/types/models.ts';
import { fetchPublicStackLogos } from '../services/apiClient.ts';

const STORAGE_KEY = 'selvix_stack_studio_logos_v1';
const UPDATE_EVENT = 'selvix:stack-studio-logos-updated';

const EMPTY_LOGOS: StackStudioLogosConfigDTO = {
  stackLogos: {},
  databaseLogos: {},
  updatedBy: null,
  updatedAt: null,
};

let memoryCache: StackStudioLogosConfigDTO | null = null;
let inflightPromise: Promise<StackStudioLogosConfigDTO> | null = null;
let lastFetchedAt = 0;
const STALE_MS = 30_000;

function readStorageCache(): StackStudioLogosConfigDTO | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StackStudioLogosConfigDTO>;
    return {
      stackLogos:
        parsed.stackLogos && typeof parsed.stackLogos === 'object' ? parsed.stackLogos : {},
      databaseLogos:
        parsed.databaseLogos && typeof parsed.databaseLogos === 'object'
          ? parsed.databaseLogos
          : {},
      updatedBy: parsed.updatedBy ?? null,
      updatedAt: parsed.updatedAt ?? null,
    };
  } catch {
    return null;
  }
}

function writeStorageCache(next: StackStudioLogosConfigDTO): void {
  try {
    // Only cache reasonably sized payloads in localStorage so quota is never exceeded
    const serialized = JSON.stringify(next);
    if (serialized.length < 2_500_000) {
      localStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function broadcastStackLogosUpdated(next: StackStudioLogosConfigDTO): void {
  memoryCache = next;
  lastFetchedAt = Date.now();
  writeStorageCache(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<StackStudioLogosConfigDTO>(UPDATE_EVENT, { detail: next }));
  }
}

async function loadLogosOnce(force = false): Promise<StackStudioLogosConfigDTO> {
  if (!force && memoryCache && Date.now() - lastFetchedAt < STALE_MS) {
    return memoryCache;
  }
  if (inflightPromise && !force) {
    return inflightPromise;
  }
  const req = fetchPublicStackLogos()
    .then((res) => {
      memoryCache = res;
      lastFetchedAt = Date.now();
      writeStorageCache(res);
      return res;
    })
    .catch(() => memoryCache ?? readStorageCache() ?? EMPTY_LOGOS)
    .finally(() => {
      inflightPromise = null;
    });
  inflightPromise = req;
  return req;
}

export function useStackStudioLogos() {
  const [logos, setLogos] = useState<StackStudioLogosConfigDTO>(() => {
    if (memoryCache) return memoryCache;
    const stored = typeof window !== 'undefined' ? readStorageCache() : null;
    if (stored) {
      memoryCache = stored;
      return stored;
    }
    return EMPTY_LOGOS;
  });

  const refresh = useCallback(async () => {
    const fresh = await loadLogosOnce(true);
    setLogos(fresh);
  }, []);

  useEffect(() => {
    let active = true;
    void loadLogosOnce(false).then((fresh) => {
      if (active) setLogos(fresh);
    });

    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<StackStudioLogosConfigDTO>).detail;
      if (detail) {
        setLogos(detail);
      }
    };

    window.addEventListener(UPDATE_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(UPDATE_EVENT, onUpdated);
    };
  }, []);

  const getStackLogo = useCallback(
    (stackId: ProjectStackId): string => logos.stackLogos[stackId] || '',
    [logos.stackLogos]
  );

  const getDatabaseLogo = useCallback(
    (dbId: DatabaseTargetId): string => logos.databaseLogos[dbId] || '',
    [logos.databaseLogos]
  );

  return {
    logos,
    getStackLogo,
    getDatabaseLogo,
    refreshStackLogos: refresh,
  };
}
