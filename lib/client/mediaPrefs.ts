import { useSyncExternalStore } from 'react';

export const MEDIA_PREFS_KEY = 'haru-media-prefs';
const MEDIA_PREFS_EVENT = 'haru-media-prefs';

export type MediaPrefs = {
  /** Feed videos start muted when true. */
  feedMuted: boolean;
  /** Ask before publishing today's shot. */
  confirmUpload: boolean;
};

export const DEFAULT_MEDIA_PREFS: MediaPrefs = {
  feedMuted: true,
  confirmUpload: true,
};

export function readMediaPrefs(): MediaPrefs {
  if (typeof window === 'undefined') return DEFAULT_MEDIA_PREFS;
  try {
    const raw = window.localStorage.getItem(MEDIA_PREFS_KEY);
    if (!raw) return DEFAULT_MEDIA_PREFS;
    const parsed = JSON.parse(raw) as Partial<MediaPrefs>;
    return {
      feedMuted: parsed.feedMuted !== false,
      confirmUpload: parsed.confirmUpload !== false,
    };
  } catch {
    return DEFAULT_MEDIA_PREFS;
  }
}

export function writeMediaPrefs(next: MediaPrefs): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(MEDIA_PREFS_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(MEDIA_PREFS_EVENT));
}

const SERVER_SNAPSHOT = JSON.stringify(DEFAULT_MEDIA_PREFS);
let snapshotCache = SERVER_SNAPSHOT;

function subscribeMediaPrefs(onStoreChange: () => void) {
  window.addEventListener(MEDIA_PREFS_EVENT, onStoreChange);
  window.addEventListener('storage', onStoreChange);
  return () => {
    window.removeEventListener(MEDIA_PREFS_EVENT, onStoreChange);
    window.removeEventListener('storage', onStoreChange);
  };
}

function mediaPrefsSnapshot() {
  const next = JSON.stringify(readMediaPrefs());
  if (next !== snapshotCache) snapshotCache = next;
  return snapshotCache;
}

export function useMediaPrefs(): MediaPrefs {
  const raw = useSyncExternalStore(subscribeMediaPrefs, mediaPrefsSnapshot, () => SERVER_SNAPSHOT);
  return JSON.parse(raw) as MediaPrefs;
}
