'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { apiPostJson } from '@/lib/client/api';
import { announceGlassDropdown, subscribeGlassDropdown } from '@/lib/client/glassDropdown';
import { photoMetaFromFile } from '@/lib/client/photoMeta';
import { appendCaptionSuggestion, type CaptionSource, type PhotoMeta } from '@/lib/captionSuggest';
import { MAX_CAPTION_LEN } from '@/lib/validation';

type ResponseBody = {
  suggestions: string[];
  source: CaptionSource;
  fallback: boolean;
  model: string | null;
};

type Props = {
  file: File | null;
  caption: string;
  onApply: (caption: string) => void;
  maxLength?: number;
};

export function CaptionSuggestions({
  file,
  caption,
  onApply,
  maxLength = MAX_CAPTION_LEN,
}: Props) {
  const [variant, setVariant] = useState(0);
  const [items, setItems] = useState<string[]>([]);
  const [source, setSource] = useState<CaptionSource | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [menuSpace, setMenuSpace] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  const dropdownId = 'caption-suggestions';
  const fileKey = file ? `${file.name}:${file.size}:${file.lastModified}` : '';
  const triggerLabel =
    busy && items.length === 0 ? '고르는 중…' : items[0] || '추천 고르기';

  useEffect(() => {
    let cancel = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        setBusy(true);
        setError('');
        try {
          const photo: PhotoMeta | undefined = await photoMetaFromFile(file);
          const data = await apiPostJson<ResponseBody>('/api/captions/suggest', {
            variant,
            photo,
          });
          if (cancel) return;
          setItems(data.suggestions.slice(0, 3));
          setSource(data.source);
        } catch (err) {
          if (cancel) return;
          setItems([]);
          setError(err instanceof Error ? err.message : '추천을 불러오지 못했어요.');
        } finally {
          if (!cancel) setBusy(false);
        }
      })();
    }, 250);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [file, fileKey, variant]);

  useEffect(() => {
    return subscribeGlassDropdown(dropdownId, () => setOpen(false));
  }, [dropdownId]);

  useEffect(() => {
    if (open) {
      setMenuSpace(true);
      return;
    }
    if (!menuSpace) return;
    const release = () => setMenuSpace(false);
    const timer = window.setTimeout(release, 400);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('keyup', release);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('keyup', release);
    };
  }, [open, menuSpace]);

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
    <div className="caption-suggest" data-testid="caption-suggestions" ref={rootRef}>
      <div className="caption-suggest-head">
        <p className="caption-suggest-label">오늘의 한 줄 추천</p>
        <button
          type="button"
          className="caption-refresh"
          onClick={() => setVariant((n) => n + 1)}
          disabled={busy}
        >
          다시 추천
        </button>
      </div>
      <div
        className={`caption-suggest-dropdown${open ? ' is-open' : ''}${menuSpace ? ' has-menu-space' : ''}`}
        data-open={open ? 'true' : 'false'}
      >
        <button
          type="button"
          className="caption-suggest-trigger lg"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label="오늘의 한 줄 추천"
          data-testid="caption-suggestions-trigger"
          disabled={busy && items.length === 0}
          onClick={() => {
            if (open) {
              setOpen(false);
              return;
            }
            announceGlassDropdown(dropdownId);
            setOpen(true);
          }}
        >
          <span>{triggerLabel}</span>
          <ChevronIcon open={open} />
        </button>
        {open ? (
          <div
            id={listId}
            className="caption-suggest-menu lg-menu"
            role="listbox"
            aria-label="오늘의 한 줄 추천"
            data-testid="caption-suggestions-menu"
          >
            {items.map((line, index) => {
              const next = appendCaptionSuggestion(caption, line, maxLength);
              const active =
                caption === line ||
                caption.endsWith(` ${line}`) ||
                caption.endsWith(`\n${line}`) ||
                caption.endsWith(`\r\n${line}`);
              return (
                <button
                  key={line}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`caption-suggest-option${active ? ' active' : ''}`}
                  data-testid={`caption-suggestion-${index}`}
                  onClick={() => {
                    onApply(next);
                    setOpen(false);
                  }}
                >
                  {line}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
      {source ? (
        <p className="caption-suggest-note">
          날짜·요일·계절·사진 정보로 골랐어요. 탭하면 이어서 붙고, 고칠 수 있어요.
        </p>
      ) : null}
      {error ? <p className="auth-error">{error}</p> : null}
    </div>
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
