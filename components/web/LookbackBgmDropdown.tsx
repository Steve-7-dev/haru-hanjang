'use client';

import { useEffect, useId, useRef, useState } from 'react';

import {
  preloadLookbackBgmPreviewTracks,
  stopLookbackBgmPreview,
  toggleLookbackBgmPreview,
  useLookbackBgmPreviewTrackId,
} from '@/lib/client/lookbackBgmPreview';
import { announceGlassDropdown, subscribeGlassDropdown } from '@/lib/client/glassDropdown';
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
  previewTestIdPrefix: string;
  className?: string;
  menuPlacement?: 'up' | 'down';
  compact?: boolean;
};

export function LookbackBgmDropdown({
  trackId,
  onSelect,
  testId,
  optionTestIdPrefix,
  previewTestIdPrefix,
  className,
  menuPlacement = 'down',
  compact = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  const previewSource = useId();
  const current = lookbackBgmTrack(trackId);
  const previewTrackId = useLookbackBgmPreviewTrackId();
  const previewPointerRef = useRef(false);

  function previewAndSelect(id: LookbackBgmTrackId) {
    const stopping = previewTrackId === id;
    if (!stopping && id !== trackId) onSelect(id);
    void toggleLookbackBgmPreview(id, previewSource);
  }

  useEffect(() => {
    preloadLookbackBgmPreviewTracks();
  }, []);

  function closeMenu() {
    setOpen(false);
    stopLookbackBgmPreview();
  }

  function openMenu() {
    announceGlassDropdown(testId);
    setOpen(true);
  }

  useEffect(() => {
    return subscribeGlassDropdown(testId, () => {
      setOpen(false);
      stopLookbackBgmPreview();
    });
  }, [testId]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        stopLookbackBgmPreview();
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        stopLookbackBgmPreview();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, previewSource]);

  useEffect(() => {
    return () => {
      stopLookbackBgmPreview();
    };
  }, [previewSource]);

  return (
    <div
      ref={rootRef}
      className={`lookback-bgm-dropdown menu-${menuPlacement}${compact ? ' is-compact' : ''}${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}
      data-testid={testId}
      data-open={open ? 'true' : 'false'}
      data-preview-track={previewTrackId ?? ''}
    >
      <button
        type="button"
        className="lookback-bgm-dropdown-trigger lg"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`배경음 ${current.label}`}
        data-testid={`${testId}-trigger`}
        onClick={() => {
          if (open) closeMenu();
          else openMenu();
        }}
      >
        {compact ? <NoteGlyph /> : null}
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
            const previewing = track.id === previewTrackId;
            return (
              <div
                key={track.id}
                className={`lookback-bgm-dropdown-row${selected ? ' active' : ''}${previewing ? ' previewing' : ''}`}
                role="option"
                aria-selected={selected}
                data-previewing={previewing ? 'true' : 'false'}
              >
                <button
                  type="button"
                  className="lookback-bgm-dropdown-select"
                  data-testid={`${optionTestIdPrefix}${track.id}`}
                  onClick={() => {
                    closeMenu();
                    if (track.id !== trackId) onSelect(track.id);
                  }}
                >
                  <span>{track.label}</span>
                  {selected ? <CheckIcon /> : null}
                </button>
                <button
                  type="button"
                  className={`lookback-bgm-dropdown-note${previewing ? ' on' : ''}`}
                  aria-label={`${track.label} 미리듣기`}
                  aria-pressed={previewing}
                  data-testid={`${previewTestIdPrefix}${track.id}`}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    previewPointerRef.current = true;
                    previewAndSelect(track.id);
                  }}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    if (previewPointerRef.current) {
                      previewPointerRef.current = false;
                      return;
                    }
                    previewAndSelect(track.id);
                  }}
                >
                  <span aria-hidden>🎵</span>
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function NoteGlyph() {
  return (
    <svg className="lookback-bgm-dropdown-glyph" viewBox="0 0 24 24" width="16" height="16" aria-hidden>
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

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className={open ? 'open' : ''}>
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
