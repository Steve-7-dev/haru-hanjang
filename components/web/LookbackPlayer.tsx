'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { withMediaWidth } from '@/lib/client/mediaUrl';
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
            src={withMediaWidth(outgoing.imageUri, 640)}
            decoding="async"
            alt=""
          />
        ) : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={`cur-${current.id}-${fadeKey}`}
          className={`lookback-layer lookback-fade-in ${panClass}`}
          src={withMediaWidth(current.imageUri, 640)}
          decoding="async"
          alt=""
        />
        <div className="lookback-vignette" />
        <div className="lookback-caption" data-testid="lookback-caption">
          <p>{subtitle}</p>
        </div>
      </div>

      <div className="lookback-bar lg" data-testid="lookback-controls">
        <button type="button" onClick={() => go(-1)} aria-label="이전" data-testid="lookback-prev">
          <SkipIcon dir="prev" />
        </button>
        <button
          type="button"
          className="focal"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? '일시정지' : '재생'}
          data-testid="lookback-play-toggle"
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button type="button" onClick={() => go(1)} aria-label="다음" data-testid="lookback-next">
          <SkipIcon dir="next" />
        </button>
        <span className="lookback-bar-gap" aria-hidden />
        <button
          type="button"
          className={musicOn && !muted ? 'on' : ''}
          onClick={() => (musicOn ? toggleMute() : void toggleMusic())}
          aria-pressed={musicOn && !muted}
          aria-label={!musicOn ? '음악 재생' : muted ? '음소거 해제' : '음소거'}
          data-testid="lookback-bgm-toggle"
        >
          {musicOn && !muted ? <NoteIcon /> : <NoteOffIcon />}
        </button>
        <audio ref={audioRef} src={BGM_SRC} loop preload="none" />
      </div>
      {musicHint ? (
        <p className="lookback-audio-note" data-testid="lookback-bgm-hint">
          {musicHint}
        </p>
      ) : null}
      <div className="lookback-progress" data-testid="lookback-progress">
        {safeSlides.length > 1 && safeSlides.length <= 12 ? (
          <span className="lookback-dots" aria-hidden>
            {safeSlides.map((slide, dot) => (
              <i key={slide.id} className={dot === index ? 'on' : ''} />
            ))}
          </span>
        ) : null}
        <span>
          {index + 1} / {safeSlides.length}
        </span>
      </div>
    </div>
  );
}

function SkipIcon({ dir }: { dir: 'prev' | 'next' }) {
  const d = dir === 'prev' ? 'M14.5 6.5 9 12l5.5 5.5' : 'M9.5 6.5 15 12l-5.5 5.5';
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M9 7.2v9.6L17 12 9 7.2Z" fill="currentColor" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M8.5 7h2.2v10H8.5V7Zm4.8 0H15.5v10h-2.2V7Z" fill="currentColor" />
    </svg>
  );
}

function NoteIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path
        d="M9.5 16.5a2.2 2.2 0 1 1-1.6-2.1V7.8l8-1.6v7.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="15.2" cy="14.6" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function NoteOffIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path
        d="M9.5 16.5a2.2 2.2 0 1 1-1.6-2.1V7.8l8-1.6v4.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="m5 5 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
