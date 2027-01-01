import { useSyncExternalStore } from 'react';

import {
  LOOKBACK_BGM_TRACKS,
  lookbackBgmSrc,
  type LookbackBgmTrackId,
} from '@/lib/lookbackBgm';

export const LOOKBACK_BGM_PREVIEW_VOLUME = 0.18;
export const LOOKBACK_BGM_PLAYBACK_EVENT = 'haru-lookback-bgm-playback';
export const LOOKBACK_BGM_PREVIEW_AUDIO_TEST_ID = 'lookback-bgm-preview-audio';

export type LookbackBgmPlaybackClaim = {
  kind: 'main' | 'preview';
  source: string;
};

let previewTrackId: LookbackBgmTrackId | null = null;
let previewSource: string | null = null;
let previewAudio: HTMLAudioElement | null = null;
let playGen = 0;
const listeners = new Set<() => void>();
const previewCache = new Map<LookbackBgmTrackId, HTMLAudioElement>();

function emit() {
  for (const listener of listeners) listener();
}

function createPreviewAudio(id: LookbackBgmTrackId): HTMLAudioElement {
  const audio = new Audio();
  audio.loop = true;
  audio.preload = 'auto';
  audio.volume = LOOKBACK_BGM_PREVIEW_VOLUME;
  audio.setAttribute('playsinline', 'true');
  audio.src = lookbackBgmSrc(id);
  audio.load();
  document.body.appendChild(audio);
  return audio;
}

function cachedAudio(id: LookbackBgmTrackId): HTMLAudioElement {
  const existing = previewCache.get(id);
  if (existing) return existing;
  const audio = createPreviewAudio(id);
  previewCache.set(id, audio);
  return audio;
}

function markPreviewAudio(audio: HTMLAudioElement | null) {
  for (const cached of previewCache.values()) {
    cached.removeAttribute('data-testid');
  }
  if (audio) audio.setAttribute('data-testid', LOOKBACK_BGM_PREVIEW_AUDIO_TEST_ID);
}

function pauseCachedPreviews() {
  for (const audio of previewCache.values()) {
    audio.pause();
  }
}

export function preloadLookbackBgmPreviewTracks() {
  if (typeof window === 'undefined') return;
  for (const track of LOOKBACK_BGM_TRACKS) {
    cachedAudio(track.id);
  }
}

export function claimLookbackBgmPlayback(claim: LookbackBgmPlaybackClaim) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(LOOKBACK_BGM_PLAYBACK_EVENT, { detail: claim }));
}

export function subscribeLookbackBgmPlayback(onClaim: (claim: LookbackBgmPlaybackClaim) => void) {
  function handler(event: Event) {
    const detail = (event as CustomEvent<LookbackBgmPlaybackClaim>).detail;
    if (!detail?.kind || !detail.source) return;
    onClaim(detail);
  }
  window.addEventListener(LOOKBACK_BGM_PLAYBACK_EVENT, handler);
  return () => window.removeEventListener(LOOKBACK_BGM_PLAYBACK_EVENT, handler);
}

export function readLookbackBgmPreviewTrackId(): LookbackBgmTrackId | null {
  return previewTrackId;
}

export function readLookbackBgmPreviewSource(): string | null {
  return previewSource;
}

export function stopLookbackBgmPreview(source?: string) {
  if (source && previewSource && previewSource !== source) return;
  playGen += 1;
  pauseCachedPreviews();
  if (previewAudio) {
    previewAudio.pause();
    try {
      previewAudio.currentTime = 0;
    } catch {
      // ignore seek errors while the element is still loading
    }
  }
  previewAudio = null;
  if (previewTrackId == null && previewSource == null) return;
  previewTrackId = null;
  previewSource = null;
  emit();
}

export async function startLookbackBgmPreview(id: LookbackBgmTrackId, source: string) {
  if (typeof window === 'undefined') return;
  claimLookbackBgmPlayback({ kind: 'preview', source });
  preloadLookbackBgmPreviewTracks();
  const audio = cachedAudio(id);
  const gen = ++playGen;
  previewTrackId = id;
  previewSource = source;
  previewAudio = audio;
  markPreviewAudio(audio);
  emit();
  pauseCachedPreviews();
  try {
    audio.currentTime = 0;
  } catch {
    // ignore seek errors while the element is still loading
  }
  audio.loop = true;
  audio.volume = LOOKBACK_BGM_PREVIEW_VOLUME;
  audio.muted = false;
  try {
    await audio.play();
  } catch {
    if (gen !== playGen) return;
    stopLookbackBgmPreview();
  }
}

export async function toggleLookbackBgmPreview(id: LookbackBgmTrackId, source: string) {
  if (previewTrackId === id) {
    stopLookbackBgmPreview();
    return;
  }
  await startLookbackBgmPreview(id, source);
}

function subscribePreview(onStoreChange: () => void) {
  listeners.add(onStoreChange);
  const unsubscribePlayback = subscribeLookbackBgmPlayback((claim) => {
    if (claim.kind === 'main') stopLookbackBgmPreview();
  });
  return () => {
    listeners.delete(onStoreChange);
    unsubscribePlayback();
  };
}

export function useLookbackBgmPreviewTrackId(): LookbackBgmTrackId | null {
  return useSyncExternalStore(subscribePreview, readLookbackBgmPreviewTrackId, () => null);
}
