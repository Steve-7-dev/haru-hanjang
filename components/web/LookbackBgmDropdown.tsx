'use client';

import { useEffect, useId, useRef, useState } from 'react';

import {
  LOOKBACK_BGM_TRACKS,
  lookbackBgmTrack,
  type LookbackBgmTrackId,
} from '@/lib/lookbackBgm';

type Props = {
  trackId: LookbackBgmTrackId;
  onSelect: (id: LookbackBgmTrackId) => void;
  testId: string;
  optionTestIdPrefix: string;
  className?: string;
  menuPlacement?: 'up' | 'down';
};

export function LookbackBgmDropdown({
  trackId,
  onSelect,
  testId,
  optionTestIdPrefix,
  className,
  menuPlacement = 'down',
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  const current = lookbackBgmTrack(trackId);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`lookback-bgm-dropdown menu-${menuPlacement}${className ? ` ${className}` : ''}`}
      data-testid={testId}
    >
      <button
        type="button"
        className="lookback-bgm-dropdown-trigger lg"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`배경음 ${current.label}`}
        data-testid={`${testId}-trigger`}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{current.label}</span>
        <ChevronIcon open={open} />
      </button>
      {open ? (
        <div
          id={listId}
          className="lookback-bgm-dropdown-menu lg-menu"
          role="listbox"
          aria-label="배경음"
          data-testid={`${testId}-menu`}
        >
          {LOOKBACK_BGM_TRACKS.map((track) => {
            const selected = track.id === trackId;
            return (
              <button
                key={track.id}
                type="button"
                role="option"
                aria-selected={selected}
                className={selected ? 'active' : ''}
                data-testid={`${optionTestIdPrefix}${track.id}`}
                onClick={() => {
                  setOpen(false);
                  if (track.id !== trackId) onSelect(track.id);
                }}
              >
                <span>{track.label}</span>
                {selected ? <CheckIcon /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={open ? 'open' : ''}>
      <path
        d="M7 10.5 12 15.5 17 10.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path
        d="M6.5 12.5 10 16l7.5-8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
