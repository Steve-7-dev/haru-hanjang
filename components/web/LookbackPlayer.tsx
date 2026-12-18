'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { formatLookbackSubtitle } from '@/lib/client/time';

export type LookbackSlide = {
  id: string;
  dayKey: string;
  imageUri: string;
  caption: string;
  subtitle?: string;
};

const SLIDE_MS = 5500;
/** Kept low so a slideshow does not blast speakers. Playback starts only from a tap. */
const BGM_VOLUME = 0.18;
const BGM_SRC = '/audio/lookback-bgm';

type Props = {
  slides: LookbackSlide[];
};

export function LookbackPlayer({ slides }: Props) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [fadeKey, setFadeKey] = useState(0);
  const [musicOn, setMusicOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicHint, setMusicHint] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const safeSlides = slides.length > 0 ? slides : [];
  const current = safeSlides[index] ?? null;
  const outgoing =
    safeSlides.length > 1 ? safeSlides[(index - 1 + safeSlides.length) % safeSlides.length] : null;

  const subtitle = useMemo(() => {
    if (!current) return '';
    return current.subtitle || formatLookbackSubtitle(current.dayKey, current.caption);
  }, [current]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = BGM_VOLUME;
    return () => {
      audio?.pause();
    };
  }, []);

  useEffect(() => {
    if (!playing || safeSlides.length <= 1) return;
    const t = window.setTimeout(() => {
      setIndex((i) => (i + 1) % safeSlides.length);
      setFadeKey((k) => k + 1);
    }, SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [playing, index, safeSlides.length]);

  if (!current) {
    return (
      <div className="lookback-empty">
        <p className="tagline">이 기간에 올린 사진이 없어요.</p>
      </div>
    );
  }

  const panClass = index % 2 === 0 ? 'lookback-ken-a' : 'lookback-ken-b';

  async function toggleMusic() {
    const audio = audioRef.current;
    if (!audio) return;
    if (musicOn) {
      audio.pause();
      setMusicOn(false);
      setMusicHint('');
      return;
    }
    audio.volume = BGM_VOLUME;
    audio.muted = muted;
    try {
      await audio.play();
      setMusicOn(true);
      setMusicHint('');
    } catch {
      setMusicOn(false);
      setMusicHint('브라우저가 재생을 막았어요. 버튼을 한 번 더 눌러 주세요.');
    }
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    const audio = audioRef.current;
    if (audio) audio.muted = next;
  }

  function go(delta: number) {
    if (safeSlides.length === 0) return;
    setIndex((i) => (i + delta + safeSlides.length) % safeSlides.length);
    setFadeKey((k) => k + 1);
  }

  return (
    <div className="lookback-stage" data-testid="lookback-stage">
      <div className="lookback-frame">
        {outgoing && fadeKey > 0 ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`out-${fadeKey}`}
            className="lookback-layer lookback-fade-out"
            src={outgoing.imageUri}
            alt=""
          />
        ) : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={`cur-${current.id}-${fadeKey}`}
          className={`lookback-layer lookback-fade-in ${panClass}`}
          src={current.imageUri}
          alt=""
        />
        <div className="lookback-vignette" />
        <div className="lookback-caption" data-testid="lookback-caption">
          <p>{subtitle}</p>
        </div>
      </div>

      <div className="lookback-controls">
        <button type="button" className="lookback-ctl lg-chip" onClick={() => go(-1)} aria-label="이전">
          이전
        </button>
        <button
          type="button"
          className="lookback-ctl primary lg-chip"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? '일시정지' : '재생'}
          data-testid="lookback-play-toggle"
        >
          {playing ? '일시정지' : '재생'}
        </button>
        <button type="button" className="lookback-ctl lg-chip" onClick={() => go(1)} aria-label="다음">
          다음
        </button>
      </div>

      <div className="lookback-audio" data-testid="lookback-bgm">
        <button
          type="button"
          className={`lookback-ctl lg-chip${musicOn ? ' primary' : ''}`}
          onClick={() => void toggleMusic()}
          aria-pressed={musicOn}
          data-testid="lookback-bgm-toggle"
        >
          {musicOn ? '음악 일시정지' : '음악 재생'}
        </button>
        <button
          type="button"
          className={`lookback-ctl lg-chip${muted ? ' primary' : ''}`}
          onClick={toggleMute}
          aria-pressed={muted}
          data-testid="lookback-bgm-mute"
        >
          {muted ? '음소거 해제' : '음소거'}
        </button>
        <audio ref={audioRef} src={BGM_SRC} loop preload="none" />
      </div>
      <p className="tagline lookback-audio-note">
        {musicHint || '음악은 버튼을 눌러야 재생됩니다. 기본 음량은 낮습니다.'}
      </p>

      <p className="tagline lookback-progress">
        {index + 1} / {safeSlides.length}
      </p>
    </div>
  );
}
