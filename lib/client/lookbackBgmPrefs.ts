import { useSyncExternalStore } from 'react';

import {
  LOOKBACK_BGM_DEFAULT_ID,
  isLookbackBgmTrackId,
  type LookbackBgmTrackId,
} from '@/lib/lookbackBgm';

export const LOOKBACK_BGM_STORAGE_KEY = 'haru-lookback-bgm';
const LOOKBACK_BGM_EVENT = 'haru-lookback-bgm';

export function readLookbackBgmTrackId(): LookbackBgmTrackId {
  if (typeof window === 'undefined') return LOOKBACK_BGM_DEFAULT_ID;
  try {
    const raw = window.localStorage.getItem(LOOKBACK_BGM_STORAGE_KEY);
    return isLookbackBgmTrackId(raw) ? raw : LOOKBACK_BGM_DEFAULT_ID;
  } catch {
    return LOOKBACK_BGM_DEFAULT_ID;
  }
}

export function writeLookbackBgmTrackId(id: LookbackBgmTrackId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOOKBACK_BGM_STORAGE_KEY, id);
  } catch {
    // ignore quota / private mode
  }
  window.dispatchEvent(new Event(LOOKBACK_BGM_EVENT));
}

function subscribeLookbackBgm(onStoreChange: () => void) {
  window.addEventListener(LOOKBACK_BGM_EVENT, onStoreChange);
  window.addEventListener('storage', onStoreChange);
  return () => {
    window.removeEventListener(LOOKBACK_BGM_EVENT, onStoreChange);
    window.removeEventListener('storage', onStoreChange);
  };
}

export function useLookbackBgmTrackId(): LookbackBgmTrackId {
  return useSyncExternalStore(
    subscribeLookbackBgm,
    readLookbackBgmTrackId,
    () => LOOKBACK_BGM_DEFAULT_ID,
  );
}
