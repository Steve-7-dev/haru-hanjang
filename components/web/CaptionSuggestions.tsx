'use client';

import { useEffect, useState } from 'react';

import { apiPostJson } from '@/lib/client/api';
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
  const fileKey = file ? `${file.name}:${file.size}:${file.lastModified}` : '';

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

  return (
    <div className="caption-suggest" data-testid="caption-suggestions">
      <div className="caption-suggest-head">
        <p className="caption-suggest-label">캡션 추천</p>
        <button
          type="button"
          className="caption-refresh"
          onClick={() => setVariant((n) => n + 1)}
          disabled={busy}
        >
          다시 추천
        </button>
      </div>
      {busy && items.length === 0 ? <p className="caption-suggest-note">고르는 중…</p> : null}
      <div className="caption-chips">
        {items.map((line) => {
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
              className={`caption-chip lg-card${active ? ' active' : ''}`}
              onClick={() => onApply(next)}
            >
              {line}
            </button>
          );
        })}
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
