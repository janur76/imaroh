// Shared in-memory cache store for /api/imaroh GET responses so Kas mutations can invalidate it.

export interface ImarohServerCacheEntry {
  expiresAt: number;
  staleUntil: number;
  payload: Record<string, unknown>;
}

const SERVER_GET_CACHE = new Map<string, ImarohServerCacheEntry>();

export function getImarohServerCache(action: string): ImarohServerCacheEntry | undefined {
  return SERVER_GET_CACHE.get(action);
}

export function setImarohServerCache(action: string, entry: ImarohServerCacheEntry): void {
  SERVER_GET_CACHE.set(action, entry);
}

export function clearImarohServerCache(action?: string): void {
  if (action) {
    SERVER_GET_CACHE.delete(action);
    return;
  }
  SERVER_GET_CACHE.clear();
}
