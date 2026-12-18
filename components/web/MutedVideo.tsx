'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';

type Props = {
  src: string;
  className?: string;
  /** Extra class on the outer media frame (defaults to post media frame). */
  frameClassName?: string;
  poster?: string;
  autoPlay?: boolean;
  loop?: boolean;
  playsInline?: boolean;
  /** Initial mute. Feed passes the saved media preference. */
  defaultMuted?: boolean;
  'data-testid'?: string;
};

function SpeakerMutedIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="none">
      <path
        d="M11 5 6 9H3v6h3l5 4V5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="m16 9 5 5M21 9l-5 5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SpeakerUnmutedIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="none">
      <path
        d="M11 5 6 9H3v6h3l5 4V5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M15.5 8.5a4.5 4.5 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Instagram-style feed video: starts muted, per-video unmute toggle bottom-right.
 */
export function MutedVideo({
  src,
  className,
  frameClassName,
  poster,
  autoPlay = true,
  loop = true,
  playsInline = true,
  defaultMuted = true,
  'data-testid': testId = 'muted-video',
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(defaultMuted);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = defaultMuted;
    el.defaultMuted = defaultMuted;
    if (!defaultMuted) {
      void el.play().catch(() => setMuted(true));
    }
  }, [src, defaultMuted]);

  useEffect(() => {
    const el = videoRef.current;
    if (el) el.muted = muted;
  }, [muted]);

  const toggleMute = useCallback((e: MouseEvent | PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setMuted((prev) => !prev);
  }, []);

  return (
    <div className={frameClassName ?? 'post-media-frame'} data-testid={`${testId}-frame`}>
      <video
        ref={videoRef}
        className={className ?? 'post-img post-video'}
        src={src}
        poster={poster}
        muted={muted}
        autoPlay={autoPlay}
        loop={loop}
        playsInline={playsInline}
        preload="metadata"
        data-testid={testId}
      />
      <button
        type="button"
        className="video-mute-toggle lg-control lg-scrim"
        aria-label={muted ? '소리 켜기' : '소리 끄기'}
        aria-pressed={muted}
        data-testid={`${testId}-mute-toggle`}
        onClick={toggleMute}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {muted ? <SpeakerMutedIcon /> : <SpeakerUnmutedIcon />}
      </button>
    </div>
  );
}
