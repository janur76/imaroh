// --- LIB API UNTUK IMAROH KALIBU ---

import { normalizeKasRecord } from "@/lib/kas-parser";

export const IMAROH_APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbwcbB0bdYWA2VKPAssCQvoIl5gCV3ZjTO3qodOMCXZ5tJ_-vZ7H0H6gjVhxBnZskb4b/exec";

export interface ImarohApiResponse {
  status?: string;
  kas?: any[];
  inventaris?: any[];
  kajian?: any[];
  profil?: any[];
  [key: string]: any;
}

export interface FetchImarohOptions {
  ttlMs?: number;
  forceRefresh?: boolean;
  allowStale?: boolean;
  timeoutMs?: number;
  onBackgroundUpdate?: (freshData: ImarohApiResponse) => void;
}

interface CacheEntry {
  timestamp: number;
  data: ImarohApiResponse;
}

const DEFAULT_TTL_MS = 60_000; // 60 detik
const DEFAULT_TIMEOUT_MS = 8_000; // 8 detik
const MEMORY_CACHE = new Map<string, CacheEntry>();
const IN_FLIGHT_REQUESTS = new Map<string, Promise<ImarohApiResponse>>();

function normalizeAction(action: string): string {
  return String(action || "all").trim() || "all";
}

function getStorageKey(safeAction: string): string {
  return `imaroh_cache_v1_${safeAction}`;
}

function normalizeResponsePayload(raw: any): ImarohApiResponse {
  const rawKas = Array.isArray(raw?.kas) ? raw.kas : [];
  const normalizedKas = rawKas.map((item: any, idx: number) =>
    item && typeof item === "object" ? normalizeKasRecord(item, idx + 2) : item
  );
  return {
    ...raw,
    kas: normalizedKas,
    inventaris: Array.isArray(raw?.inventaris) ? raw.inventaris : [],
    kajian: Array.isArray(raw?.kajian) ? raw.kajian : [],
    profil: Array.isArray(raw?.profil) ? raw.profil : [],
  };
}

function readCachedEntry(safeAction: string): CacheEntry | null {
  const mem = MEMORY_CACHE.get(safeAction);
  if (mem) return mem;

  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(getStorageKey(safeAction));
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEntry;
        if (parsed && typeof parsed.timestamp === "number" && parsed.data) {
          const normalized = normalizeResponsePayload(parsed.data);
          const entry: CacheEntry = { timestamp: parsed.timestamp, data: normalized };
          MEMORY_CACHE.set(safeAction, entry);
          return entry;
        }
      }
    } catch {
      // Abaikan error akses sessionStorage
    }
  }

  return null;
}

function writeCachedEntry(safeAction: string, data: ImarohApiResponse): void {
  if (data.status === "error") return;

  const entry: CacheEntry = {
    timestamp: Date.now(),
    data: normalizeResponsePayload(data),
  };
  MEMORY_CACHE.set(safeAction, entry);

  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(getStorageKey(safeAction), JSON.stringify(entry));
    } catch {
      // Abaikan jika kuota sessionStorage penuh
    }
  }
}

export function clearImarohCache(action?: string): void {
  if (action) {
    const safeAction = normalizeAction(action);
    MEMORY_CACHE.delete(safeAction);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(getStorageKey(safeAction));
      } catch {
        // Abaikan
      }
    }
    return;
  }

  MEMORY_CACHE.clear();
  if (typeof window !== "undefined") {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const key = window.sessionStorage.key(i);
        if (key && key.startsWith("imaroh_cache_v1_")) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
    } catch {
      // Abaikan
    }
  }
}

async function requestFreshImarohData(
  safeAction: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  forceRefresh = false
): Promise<ImarohApiResponse> {
  const cacheKey = forceRefresh ? `${safeAction}:fresh` : safeAction;
  const existingInFlight = IN_FLIGHT_REQUESTS.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const promise = (async (): Promise<ImarohApiResponse> => {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer =
      controller && timeoutMs > 0
        ? setTimeout(() => controller.abort(), timeoutMs)
        : null;

    try {
      const encodedAction = encodeURIComponent(safeAction);
      const refreshQuery = forceRefresh ? "&refresh=1" : "";

      let data: any = null;
      if (typeof window !== "undefined") {
        try {
          const proxyUrl = `/api/imaroh?action=${encodedAction}${refreshQuery}`;
          const proxyRes = await fetch(proxyUrl, {
            method: "GET",
            cache: "no-store",
            signal: controller?.signal,
          });
          if (proxyRes.ok) {
            const proxyJson = await proxyRes.json();
            if (proxyJson && proxyJson.status !== "error") {
              data = proxyJson;
            }
          }
        } catch {
          // Fallback ke Apps Script langsung jika proxy gagal
        }
      }

      if (!data) {
        const targetUrl = `${IMAROH_APPS_SCRIPT_URL}?action=${encodedAction}`;
        const res = await fetch(targetUrl, {
          method: "GET",
          cache: "no-store",
          signal: controller?.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }

        data = await res.json();
      }

      const normalized = normalizeResponsePayload(data);
      writeCachedEntry(safeAction, normalized);
      return normalized;
    } catch (error) {
      console.error("Gagal mengambil data dari Google Sheets:", error);
      const fallbackCache = readCachedEntry(safeAction);
      if (fallbackCache) {
        return fallbackCache.data;
      }
      return {
        status: "error",
        kas: [],
        inventaris: [],
        kajian: [],
        profil: [],
      };
    } finally {
      if (timer) clearTimeout(timer);
      IN_FLIGHT_REQUESTS.delete(cacheKey);
    }
  })();

  IN_FLIGHT_REQUESTS.set(cacheKey, promise);
  return promise;
}

export async function fetchImarohData(
  action = "all",
  options: FetchImarohOptions = {}
): Promise<ImarohApiResponse> {
  const safeAction = normalizeAction(action);
  const ttlMs = typeof options.ttlMs === "number" ? options.ttlMs : DEFAULT_TTL_MS;
  const timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
  const shouldAllowStale =
    options.allowStale !== undefined ? options.allowStale : Boolean(options.onBackgroundUpdate);
  const cached = readCachedEntry(safeAction);
  const isFresh = Boolean(cached && Date.now() - cached.timestamp < ttlMs);

  if (!options.forceRefresh && isFresh && cached) {
    return cached.data;
  }

  if (!options.forceRefresh && shouldAllowStale && cached) {
    requestFreshImarohData(safeAction, timeoutMs, false)
      .then((fresh) => {
        if (options.onBackgroundUpdate && fresh.status !== "error") {
          options.onBackgroundUpdate(fresh);
        }
      })
      .catch(() => {
        // Sudah ditangani di requestFreshImarohData
      });
    return cached.data;
  }

  return requestFreshImarohData(safeAction, timeoutMs, Boolean(options.forceRefresh));
}
