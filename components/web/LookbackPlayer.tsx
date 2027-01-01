'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';

import {
  readLookbackBgmTrackId,
  useLookbackBgmTrackId,
  writeLookbackBgmTrackId,
} from '@/lib/client/lookbackBgmPrefs';
import {
  claimLookbackBgmPlayback,
  subscribeLookbackBgmPlayback,
} from '@/lib/client/lookbackBgmPreview';
import { withMediaWidth } from '@/lib/client/mediaUrl';
import { formatKstMonthDay } from '@/lib/client/time';
import { lookbackBgmSrc, type LookbackBgmTrackId } from '@/lib/lookbackBgm';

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
const CROSSFADE_MS = 420;

type Props = {
  slides: LookbackSlide[];
};

function sameSrc(audio: HTMLAudioElement, src: string) {
  try {
    return new URL(audio.src, window.location.origin).pathname + new URL(audio.src, window.location.origin).search === src;
  } catch {
    return audio.getAttribute('src') === src;
  }
}

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function LookbackPlayer({ slides }: Props) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [fadeKey, setFadeKey] = useState(0);
  const [captionLeaving, setCaptionLeaving] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicHint, setMusicHint] = useState('');
  const trackId = useLookbackBgmTrackId();
  const audioARef = useRef<HTMLAudioElement | null>(null);
  const audioBRef = useRef<HTMLAudioElement | null>(null);
  const activeSlotRef = useRef<0 | 1>(0);
  const musicOnRef = useRef(false);
  const mutedRef = useRef(false);
  const switchGenRef = useRef(0);
  const appliedTrackRef = useRef<LookbackBgmTrackId | null>(null);
  const playerSource = useId();

  const safeSlides = slides.length > 0 ? slides : [];
  const current = safeSlides[index] ?? null;
  const outgoing =
    safeSlides.length > 1 ? safeSlides[(index - 1 + safeSlides.length) % safeSlides.length] : null;

  const currentCopy = useMemo(() => slideCopy(current), [current]);
  const outgoingCopy = useMemo(() => (outgoing ? slideCopy(outgoing) : null), [outgoing]);

  function audios() {
    return [audioARef.current, audioBRef.current] as const;
  }

  function activeAudio() {
    return audios()[activeSlotRef.current];
  }

  function idleAudio() {
    return audios()[activeSlotRef.current === 0 ? 1 : 0];
  }

  function applyMuteAndVolume(audio: HTMLAudioElement | null, volume = BGM_VOLUME) {
    if (!audio) return;
    audio.volume = volume;
    audio.muted = mutedRef.current;
  }

  useEffect(() => {
    musicOnRef.current = musicOn;
  }, [musicOn]);

  useEffect(() => {
    mutedRef.current = muted;
    for (const audio of audios()) {
      if (audio) audio.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    const src = lookbackBgmSrc(readLookbackBgmTrackId());
    const audio = audioARef.current;
    applyMuteAndVolume(audioARef.current);
    applyMuteAndVolume(audioBRef.current);
    if (audio) {
      audio.src = src;
      applyMuteAndVolume(audio);
    }
    appliedTrackRef.current = readLookbackBgmTrackId();
    const audioA = audioARef.current;
    const audioB = audioBRef.current;
    return () => {
      switchGenRef.current += 1;
      audioA?.pause();
      audioB?.pause();
    };
  }, []);

  useEffect(() => {
    if (appliedTrackRef.current === trackId) return;
    appliedTrackRef.current = trackId;
    void switchTrack(trackId, false);
    // switchTrack closes over refs; trackId is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackId]);

  useEffect(() => {
    return subscribeLookbackBgmPlayback((claim) => {
      if (claim.source === playerSource) return;
      switchGenRef.current += 1;
      audioARef.current?.pause();
      audioBRef.current?.pause();
      if (!musicOnRef.current) return;
      musicOnRef.current = false;
      setMusicOn(false);
    });
  }, [playerSource]);

  useEffect(() => {
    if (fadeKey === 0) return;
    setCaptionLeaving(true);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = window.setTimeout(() => setCaptionLeaving(false), reduce ? 0 : 700);
    return () => window.clearTimeout(t);
  }, [fadeKey]);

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

  async function switchTrack(nextId: LookbackBgmTrackId, persist: boolean) {
    const src = lookbackBgmSrc(nextId);
    if (persist) writeLookbackBgmTrackId(nextId);
    const gen = ++switchGenRef.current;
    const active = activeAudio();
    if (!active) return;

    if (!musicOnRef.current) {
      idleAudio()?.pause();
      if (!sameSrc(active, src)) {
        active.src = src;
        active.load();
      }
      applyMuteAndVolume(active);
      return;
    }

    if (sameSrc(active, src) && !active.paused) return;

    const incoming = idleAudio();
    if (!incoming) {
      active.src = src;
      applyMuteAndVolume(active);
      try {
        await active.play();
      } catch {
        setMusicOn(false);
        musicOnRef.current = false;
        setMusicHint('브라우저가 재생을 막았어요. 버튼을 한 번 더 눌러 주세요.');
      }
      return;
    }

    incoming.src = src;
    incoming.currentTime = 0;
    incoming.loop = true;
    applyMuteAndVolume(incoming, 0);
    try {
      await incoming.play();
    } catch {
      if (gen !== switchGenRef.current) return;
      setMusicHint('브라우저가 재생을 막았어요. 버튼을 한 번 더 눌러 주세요.');
      return;
    }
    if (gen !== switchGenRef.current) {
      incoming.pause();
      return;
    }

    const started = performance.now();
    while (performance.now() - started < CROSSFADE_MS) {
      if (gen !== switchGenRef.current) {
        incoming.pause();
        return;
      }
      const t = Math.min(1, (performance.now() - started) / CROSSFADE_MS);
      active.volume = BGM_VOLUME * (1 - t);
      incoming.volume = BGM_VOLUME * t;
      await wait(32);
    }
    if (gen !== switchGenRef.current) {
      incoming.pause();
      return;
    }
    active.pause();
    applyMuteAndVolume(active);
    applyMuteAndVolume(incoming);
    activeSlotRef.current = activeSlotRef.current === 0 ? 1 : 0;
  }

  async function toggleMusic() {
    const audio = activeAudio();
    if (!audio) return;
    if (musicOn) {
      switchGenRef.current += 1;
      audioARef.current?.pause();
      audioBRef.current?.pause();
      setMusicOn(false);
      musicOnRef.current = false;
      setMusicHint('');
      return;
    }
    const src = lookbackBgmSrc(trackId);
    if (!sameSrc(audio, src)) {
      audio.src = src;
    }
    applyMuteAndVolume(audio);
    try {
      claimLookbackBgmPlayback({ kind: 'main', source: playerSource });
      await audio.play();
      setMusicOn(true);
      musicOnRef.current = true;
      setMusicHint('');
    } catch {
      setMusicOn(false);
      musicOnRef.current = false;
      setMusicHint('브라우저가 재생을 막았어요. 버튼을 한 번 더 눌러 주세요.');
    }
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    for (const audio of audios()) {
      if (audio) audio.muted = next;
    }
  }

  function go(delta: number) {
    if (safeSlides.length === 0) return;
    setIndex((i) => (i + delta + safeSlides.length) % safeSlides.length);
    setFadeKey((k) => k + 1);
  }

  return (
    <div
      className="lookback-stage"
      data-testid="lookback-stage"
      data-bgm-track={trackId}
      data-bgm-playing={musicOn ? 'true' : 'false'}
      data-slide-count={String(safeSlides.length)}
    >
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
        <div className="lookback-caption" data-testid="lookback-caption" data-day-key={current.dayKey}>
          {outgoingCopy && captionLeaving ? (
            <div
              key={`out-copy-${fadeKey}`}
              className="lookback-caption-copy lookback-caption-out"
              onAnimationEnd={() => setCaptionLeaving(false)}
            >
              <p className="lookback-caption-date">{outgoingCopy.date}</p>
              {outgoingCopy.line ? <p className="lookback-caption-line">{outgoingCopy.line}</p> : null}
            </div>
          ) : null}
          <div key={`copy-${current.id}-${fadeKey}`} className="lookback-caption-copy lookback-caption-in">
            <p className="lookback-caption-date" data-testid="lookback-caption-date">
              {currentCopy.date}
            </p>
            {currentCopy.line ? (
              <p className="lookback-caption-line" data-testid="lookback-caption-line">
                {currentCopy.line}
              </p>
            ) : null}
          </div>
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
        <audio ref={audioARef} loop preload="none" data-testid="lookback-bgm-audio" />
        <audio ref={audioBRef} loop preload="none" data-testid="lookback-bgm-audio-alt" />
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

function slideCopy(slide: LookbackSlide | null): { date: string; line: string } {
  if (!slide) return { date: '', line: '' };
  let line = slide.caption.trim();
  const date = formatKstMonthDay(slide.dayKey);
  if (line) {
    const escaped = date.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const prefix = new RegExp(`^${escaped}\\s*[,，]?\\s*`);
    for (let i = 0; i < 4 && prefix.test(line); i += 1) {
      line = line.replace(prefix, '').trim();
    }
  }
  return { date, line };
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
