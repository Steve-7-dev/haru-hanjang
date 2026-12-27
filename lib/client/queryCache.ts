type CacheEntry<T> = { data: T; updatedAt: number };

const store = new Map<string, CacheEntry<unknown>>();

export function readCache<T>(key: string): T | undefined {
  return store.get(key)?.data as T | undefined;
}

export function writeCache<T>(key: string, data: T): void {
  store.set(key, { data, updatedAt: Date.now() });
}

export function invalidateCache(match?: string | RegExp): void {
  if (!match) {
    store.clear();
    return;
  }
  for (const key of [...store.keys()]) {
    if (typeof match === 'string' ? key === match || key.startsWith(match) : match.test(key)) {
      store.delete(key);
    }
  }
}

export function invalidateAppData(): void {
  invalidateCache();
}
