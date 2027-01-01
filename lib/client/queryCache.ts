type CacheEntry<T> = { data: T; updatedAt: number };

const store = new Map<string, CacheEntry<unknown>>();
const STORAGE_PREFIX = 'haru.qc.';
const MAX_AGE_MS = 5 * 60 * 1000;

function storageKey(key: string): string {
  return `${STORAGE_PREFIX}${key}`;
}

function readStorage<T>(key: string): T | undefined {
  if (typeof sessionStorage === 'undefined') return undefined;
  try {
    const raw = sessionStorage.getItem(storageKey(key));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.updatedAt !== 'number') return undefined;
    if (Date.now() - parsed.updatedAt > MAX_AGE_MS) {
      sessionStorage.removeItem(storageKey(key));
      return undefined;
    }
    return parsed.data;
  } catch {
    return undefined;
  }
}

function writeStorage<T>(key: string, entry: CacheEntry<T>): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(storageKey(key), JSON.stringify(entry));
  } catch {
    /* quota / private mode */
  }
}

function removeStorage(key: string): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(storageKey(key));
  } catch {
    /* ignore */
  }
}

function clearStorage(match?: string | RegExp): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const full = sessionStorage.key(i);
      if (full?.startsWith(STORAGE_PREFIX)) keys.push(full);
    }
    for (const full of keys) {
      const key = full.slice(STORAGE_PREFIX.length);
      if (
        !match ||
        (typeof match === 'string' ? key === match || key.startsWith(match) : match.test(key))
      ) {
        sessionStorage.removeItem(full);
      }
    }
  } catch {
    /* ignore */
  }
}

export function readCache<T>(key: string): T | undefined {
  const memory = store.get(key);
  if (memory) {
    if (Date.now() - memory.updatedAt > MAX_AGE_MS) {
      store.delete(key);
    } else {
      return memory.data as T;
    }
  }
  const stored = readStorage<T>(key);
  if (stored !== undefined) {
    store.set(key, { data: stored, updatedAt: Date.now() });
    return stored;
  }
  return undefined;
}

export function writeCache<T>(key: string, data: T): void {
  const entry = { data, updatedAt: Date.now() };
  store.set(key, entry);
  writeStorage(key, entry);
}

export function invalidateCache(match?: string | RegExp): void {
  if (!match) {
    store.clear();
    clearStorage();
    return;
  }
  for (const key of [...store.keys()]) {
    if (typeof match === 'string' ? key === match || key.startsWith(match) : match.test(key)) {
      store.delete(key);
      removeStorage(key);
    }
  }
  clearStorage(match);
}

export function invalidateAppData(): void {
  invalidateCache();
}
