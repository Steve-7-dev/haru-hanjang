export const LOOKBACK_BGM_DEFAULT_ID = 'soft-day';

export const LOOKBACK_BGM_TRACKS = [
  {
    id: 'soft-day',
    label: '기본',
    title: 'Soft Day',
    file: 'lookback-bgm.m4a',
  },
  {
    id: 'calm-piano',
    label: '피아노',
    title: 'Calm Piano',
    file: 'lookback-bgm-calm-piano.m4a',
  },
  {
    id: 'bright-acoustic',
    label: '어쿠스틱',
    title: 'Bright Acoustic',
    file: 'lookback-bgm-bright-acoustic.m4a',
  },
  {
    id: 'chill-lofi',
    label: '로파이',
    title: 'Chill Lofi',
    file: 'lookback-bgm-chill-lofi.m4a',
  },
  {
    id: 'music-box',
    label: '오르골',
    title: 'Music Box',
    file: 'lookback-bgm-music-box.m4a',
  },
] as const;

export type LookbackBgmTrackId = (typeof LOOKBACK_BGM_TRACKS)[number]['id'];

const TRACK_IDS = new Set<string>(LOOKBACK_BGM_TRACKS.map((track) => track.id));

export function isLookbackBgmTrackId(value: unknown): value is LookbackBgmTrackId {
  return typeof value === 'string' && TRACK_IDS.has(value);
}

export function lookbackBgmTrack(id: LookbackBgmTrackId = LOOKBACK_BGM_DEFAULT_ID) {
  return LOOKBACK_BGM_TRACKS.find((track) => track.id === id) ?? LOOKBACK_BGM_TRACKS[0];
}

export function lookbackBgmFile(id: string | null | undefined): string {
  const track = isLookbackBgmTrackId(id) ? lookbackBgmTrack(id) : lookbackBgmTrack();
  return track.file;
}

/** Default URL stays `/audio/lookback-bgm` so existing players keep working. */
export function lookbackBgmSrc(id: string | null | undefined): string {
  const trackId = isLookbackBgmTrackId(id) ? id : LOOKBACK_BGM_DEFAULT_ID;
  if (trackId === LOOKBACK_BGM_DEFAULT_ID) return '/audio/lookback-bgm';
  return `/audio/lookback-bgm?track=${encodeURIComponent(trackId)}`;
}
