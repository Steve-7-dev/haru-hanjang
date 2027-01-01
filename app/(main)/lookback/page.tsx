'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { LookbackBgmDropdown } from '@/components/web/LookbackBgmDropdown';
import { LookbackPlayer, type LookbackSlide } from '@/components/web/LookbackPlayer';
import { LookbackRangeDropdown, type LookbackPreset } from '@/components/web/LookbackRangeDropdown';
import { useAuth } from '@/components/web/AuthProvider';
import { BrandHomeButton } from '@/components/web/BrandHomeButton';
import { BrandWordmark } from '@/components/web/BrandWordmark';
import { CycleLoader, PageLoader } from '@/components/web/CycleLoader';
import { apiGet } from '@/lib/client/api';
import {
  clientKstDayKey,
  clientMonthAgoDayKey,
  defaultLookbackRange,
  isAfterKstToday,
  isDayKey,
  shiftDayKey,
} from '@/lib/client/calendar';
import {
  useLookbackBgmTrackId,
  writeLookbackBgmTrackId,
} from '@/lib/client/lookbackBgmPrefs';
import { readCache, writeCache } from '@/lib/client/queryCache';

function rangeError(start: string, end: string, today: string): string | null {
  if (!isDayKey(start) || !isDayKey(end) || !isDayKey(today)) return '시작일과 종료일을 확인해 주세요.';
  if (start > end) return '시작일이 종료일보다 늦을 수 없어요.';
  if (isAfterKstToday(end, today) || isAfterKstToday(start, today)) {
    return '종료일은 오늘 이후로 둘 수 없어요.';
  }
  return null;
}

function compactDay(dayKey: string): string {
  const [year, month, day] = dayKey.split('-');
  if (!year || !month || !day) return dayKey;
  return `${year.slice(-2)}.${month}.${day}`;
}

export default function LookbackPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const today = useMemo(() => clientKstDayKey(), []);
  const initialRange = useMemo(() => defaultLookbackRange(today), [today]);
  const [start, setStart] = useState(initialRange.start);
  const [end, setEnd] = useState(initialRange.end);
  const [preset, setPreset] = useState<LookbackPreset>('month');
  const [firstDayKey, setFirstDayKey] = useState<string | null>(null);
  const [slides, setSlides] = useState<LookbackSlide[]>([]);
  const [error, setError] = useState('');
  const [rangeHint, setRangeHint] = useState('');
  const [busy, setBusy] = useState(true);
  const trackId = useLookbackBgmTrackId();

  const loadBounds = useCallback(async () => {
    try {
      const data = await apiGet<{ firstDayKey: string | null }>('/api/lookback?mode=bounds');
      setFirstDayKey(data.firstDayKey);
    } catch {
      setFirstDayKey(null);
    }
  }, []);

  const loadRange = useCallback(async (from: string, to: string) => {
    const invalid = rangeError(from, to, today);
    if (invalid) {
      setRangeHint(invalid);
      return;
    }
    setRangeHint('');
    const cacheKey = `lookback:range:${from}:${to}`;
    const cached = readCache<LookbackSlide[]>(cacheKey);
    if (cached) {
      setSlides(cached);
      setBusy(false);
    } else {
      setBusy(true);
    }
    setError('');
    try {
      const data = await apiGet<{ posts: LookbackSlide[] }>(
        `/api/lookback?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      );
      writeCache(cacheKey, data.posts);
      setSlides(data.posts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Memories를 불러오지 못했어요.');
      setSlides([]);
    } finally {
      setBusy(false);
    }
  }, [today]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    void loadBounds();
  }, [loading, user, router, loadBounds]);

  useEffect(() => {
    if (loading || !user) return;
    void loadRange(start, end);
  }, [loading, user, start, end, loadRange]);

  async function applyPreset(next: Exclude<LookbackPreset, 'custom'>) {
    const nextEnd = today;
    let nextStart = clientMonthAgoDayKey(today);
    if (next === 'week') nextStart = shiftDayKey(today, -7);
    if (next === 'all') {
      let first = firstDayKey;
      if (!first) {
        try {
          const data = await apiGet<{ firstDayKey: string | null }>('/api/lookback?mode=bounds');
          first = data.firstDayKey;
          setFirstDayKey(first);
        } catch {
          first = null;
        }
      }
      nextStart = first && first <= today ? first : today;
    }
    setPreset(next);
    setStart(nextStart);
    setEnd(nextEnd);
  }

  function onStartChange(next: string) {
    const invalid = rangeError(next, end, today);
    if (invalid) {
      setRangeHint(invalid);
      return;
    }
    setRangeHint('');
    setPreset('custom');
    setStart(next);
  }

  function onEndChange(next: string) {
    const invalid = rangeError(start, next, today);
    if (invalid) {
      setRangeHint(invalid);
      return;
    }
    setRangeHint('');
    setPreset('custom');
    setEnd(next);
  }

  if (!loading && !user) {
    return <PageLoader />;
  }

  if (loading || !user) {
    return <CycleLoader />;
  }

  return (
    <>
      <header className="topbar lg-bar">
        <Link href="/profile" className="lookback-back" aria-label="뒤로">
          ←
        </Link>
        <BrandWordmark as="h1" className="topbar-brand memories-wordmark" data-testid="lookback-title">
          Memories
        </BrandWordmark>
        <BrandHomeButton className="lookback-mark-btn" imgClassName="lookback-mark" size={28} />
      </header>

      <div className="page lookback-page">
        {error ? <p className="auth-error">{error}</p> : null}

        <section className="lookback-range lg lg-card" data-testid="lookback-range">
          <div className="lookback-range-bar" data-testid="lookback-settings-row">
            <div className="lookback-range-span" data-testid="lookback-range-span">
              <label className="lookback-date-chip">
                <span data-testid="lookback-start-label">{compactDay(start)}</span>
                <input
                  type="date"
                  className="lookback-date-input"
                  data-testid="lookback-start"
                  aria-label="시작일"
                  value={start}
                  max={end < today ? end : today}
                  onChange={(e) => onStartChange(e.target.value)}
                />
              </label>
              <span className="lookback-range-tilde" aria-hidden>
                ~
              </span>
              <label className="lookback-date-chip">
                <span data-testid="lookback-end-label">{compactDay(end)}</span>
                <input
                  type="date"
                  className="lookback-date-input"
                  data-testid="lookback-end"
                  aria-label="종료일"
                  value={end}
                  min={start}
                  max={today}
                  onChange={(e) => onEndChange(e.target.value)}
                />
              </label>
            </div>
            <LookbackRangeDropdown value={preset} onSelect={(id) => void applyPreset(id)} />
            <LookbackBgmDropdown
              trackId={trackId}
              testId="lookback-bgm-picker"
              optionTestIdPrefix="lookback-bgm-track-"
              previewTestIdPrefix="lookback-bgm-preview-"
              menuPlacement="down"
              className="lookback-range-bgm"
              compact
              onSelect={(id) => writeLookbackBgmTrackId(id)}
            />
          </div>
          {rangeHint ? (
            <p className="lookback-range-hint" data-testid="lookback-range-hint">
              {rangeHint}
            </p>
          ) : null}
        </section>

        {busy ? (
          <CycleLoader size="compact" />
        ) : slides.length === 0 ? (
          <div className="lookback-empty" data-testid="lookback-empty">
            <p className="tagline">이 기간에 올린 사진이 없어요.</p>
          </div>
        ) : (
          <LookbackPlayer
            key={`${start}:${end}:${slides.map((s) => s.id).join(',')}`}
            slides={slides}
          />
        )}
      </div>
    </>
  );
}
