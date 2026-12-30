import { useSyncExternalStore } from 'react';

import { lookbackBgmSrc, type LookbackBgmTrackId } from '@/lib/lookbackBgm';

export const LOOKBACK_BGM_PREVIEW_VOLUME = 0.18;
export const LOOKBACK_BGM_PLAYBACK_EVENT = 'haru-lookback-bgm-playback';

export type LookbackBgmPlaybackClaim = {
  kind: 'main' | 'preview';
  source: string;
};

let previewTrackId: LookbackBgmTrackId | null = null;
let previewSource: string | null = null;
let previewAudio: HTMLAudioElement | null = null;
let playGen = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function ensureAudio(): HTMLAudioElement {
  if (previewAudio) return previewAudio;
  const audio = new Audio();
  audio.loop = true;
  audio.preload = 'none';
  audio.volume = LOOKBACK_BGM_PREVIEW_VOLUME;
  audio.setAttribute('data-testid', 'lookback-bgm-preview-audio');
  document.body.appendChild(audio);
  previewAudio = audio;
  return audio;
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
  if (previewAudio) {
    previewAudio.pause();
    previewAudio.removeAttribute('src');
    previewAudio.load();
  }
  if (previewTrackId == null && previewSource == null) return;
  previewTrackId = null;
  previewSource = null;
  emit();
}

export async function startLookbackBgmPreview(id: LookbackBgmTrackId, source: string) {
  if (typeof window === 'undefined') return;
  claimLookbackBgmPlayback({ kind: 'preview', source });
  const audio = ensureAudio();
  const gen = ++playGen;
  previewTrackId = id;
  previewSource = source;
  emit();
  audio.pause();
  audio.src = lookbackBgmSrc(id);
  audio.currentTime = 0;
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
