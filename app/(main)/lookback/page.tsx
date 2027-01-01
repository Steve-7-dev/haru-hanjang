'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { LookbackPlayer, type LookbackSlide } from '@/components/web/LookbackPlayer';
import { useAuth } from '@/components/web/AuthProvider';
import { BrandWordmark } from '@/components/web/BrandWordmark';
import { CycleLoader, PageLoader } from '@/components/web/CycleLoader';
import { apiGet } from '@/lib/client/api';
import { clientKstYearMonth } from '@/lib/client/calendar';
import { withMediaWidth } from '@/lib/client/mediaUrl';
import { readCache, writeCache } from '@/lib/client/queryCache';
import { formatKstDayHeader } from '@/lib/client/time';

type Period = 'week' | 'month' | 'all';

const PERIODS: { id: Period; label: string }[] = [
  { id: 'week', label: '이번 주' },
  { id: 'month', label: '이번 달' },
  { id: 'all', label: '전체' },
];

type OnThisDay = {
  match: 'exact' | 'nearest' | 'none';
  label: string;
  post: LookbackSlide | null;
};

export default function LookbackPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const now = clientKstYearMonth();
  const [period, setPeriod] = useState<Period>('month');
  const [slides, setSlides] = useState<LookbackSlide[]>([]);
  const [onThisDay, setOnThisDay] = useState<OnThisDay | null>(null);
  const [recapMonth, setRecapMonth] = useState(
    `${now.year}-${String(now.month).padStart(2, '0')}`,
  );
  const [recap, setRecap] = useState<LookbackSlide[]>([]);
  const [recapOpen, setRecapOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);

  const load = useCallback(async (p: Period, month: string) => {
    const cacheKey = `lookback:${p}:${month}`;
    const cached = readCache<{
      slides: LookbackSlide[];
      onThisDay: OnThisDay;
      recap: LookbackSlide[];
    }>(cacheKey);
    if (cached) {
      setSlides(cached.slides);
      setOnThisDay(cached.onThisDay);
      setRecap(cached.recap);
      setBusy(false);
    } else {
      setBusy(true);
    }
    setError('');
    try {
      const [periodData, dayData, recapData] = await Promise.all([
        apiGet<{ posts: LookbackSlide[] }>(`/api/lookback?period=${p}`),
        apiGet<OnThisDay>('/api/lookback?mode=onthisday'),
        apiGet<{ posts: LookbackSlide[] }>(`/api/lookback?mode=recap&month=${month}`),
      ]);
      writeCache(cacheKey, {
        slides: periodData.posts,
        onThisDay: dayData,
        recap: recapData.posts,
      });
      setSlides(periodData.posts);
      setOnThisDay(dayData);
      setRecap(recapData.posts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Memories를 불러오지 못했어요.');
      setSlides([]);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    void load(period, recapMonth);
  }, [loading, user, router, period, recapMonth, load]);

  function shiftRecap(delta: number) {
    const [y, m] = recapMonth.split('-').map(Number);
    let year = y;
    let month = m + delta;
    if (month < 1) {
      month = 12;
      year -= 1;
    } else if (month > 12) {
      month = 1;
      year += 1;
    }
    const next = `${year}-${String(month).padStart(2, '0')}`;
    const current = `${now.year}-${String(now.month).padStart(2, '0')}`;
    if (next > current) return;
    setRecapMonth(next);
    setRecapOpen(false);
  }

  if (!loading && !user) {
    return <PageLoader />;
  }

  if (loading || !user) {
    return <CycleLoader />;
  }

  const recapLabel = `${Number(recapMonth.slice(0, 4))}년 ${Number(recapMonth.slice(5, 7))}월`;
  const canNextRecap = recapMonth < `${now.year}-${String(now.month).padStart(2, '0')}`;

  return (
    <>
      <header className="topbar lg-bar">
        <Link href="/profile" className="lookback-back" aria-label="뒤로">
          ←
        </Link>
        <BrandWordmark as="h1" className="topbar-brand memories-wordmark" data-testid="lookback-title">
          Memories
        </BrandWordmark>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="lookback-mark" src="/brand-mark.png" alt="" width={28} height={28} />
      </header>

      <div className="page lookback-page">
        {error ? <p className="auth-error">{error}</p> : null}

        <section className="onthisday-card lg lg-card" data-testid="memories-on-this-day">
          <p className="onthisday-kicker">{onThisDay?.label || '1년 전 오늘'}</p>
          {busy ? (
            <CycleLoader size="compact" />
          ) : onThisDay?.post ? (
            <Link href={`/comments/${onThisDay.post.id}`} className="onthisday-body">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={withMediaWidth(onThisDay.post.imageUri, 640)}
                alt=""
                className="onthisday-photo"
                loading="lazy"
                decoding="async"
              />
              <div>
                <strong>{formatKstDayHeader(onThisDay.post.dayKey)}</strong>
                {onThisDay.post.caption.trim() ? <p>{onThisDay.post.caption}</p> : null}
                {onThisDay.match === 'nearest' ? (
                  <span className="onthisday-note">그날 기록이 없어 가장 가까운 과거를 가져왔어요.</span>
                ) : null}
              </div>
            </Link>
          ) : (
            <p className="tagline">아직 돌아볼 지난 기록이 없어요.</p>
          )}
        </section>

        <section className="month-recap lg lg-card" data-testid="memories-month-recap">
          <div className="day-calendar-nav">
            <button type="button" className="day-calendar-nav-btn lg-control" onClick={() => shiftRecap(-1)} aria-label="이전 달">
              ‹
            </button>
            <h2 className="day-calendar-title">{recapLabel} 묶음</h2>
            <button
              type="button"
              className="day-calendar-nav-btn lg-control"
              onClick={() => shiftRecap(1)}
              aria-label="다음 달"
              disabled={!canNextRecap}
            >
              ›
            </button>
          </div>
          {recap.length === 0 ? (
            <p className="tagline">이 달에 올린 사진이 없어요.</p>
          ) : (
            <>
              <div className="month-collage" data-testid="memories-collage">
                {recap.slice(0, 9).map((slide) => (
                  <Link key={slide.id} href={`/comments/${slide.id}`} className="month-collage-tile">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={withMediaWidth(slide.imageUri, 256)} alt="" loading="lazy" decoding="async" />
                  </Link>
                ))}
              </div>
              <button
                type="button"
                className="auth-btn"
                data-testid="memories-recap-play"
                onClick={() => setRecapOpen((v) => !v)}
              >
                {recapOpen ? '슬라이드 닫기' : '한 달 슬라이드 보기'}
              </button>
              {recapOpen ? (
                <LookbackPlayer key={`recap:${recap.map((s) => s.id).join(',')}`} slides={recap} />
              ) : null}
            </>
          )}
        </section>

        <div className="lookback-periods" role="tablist" aria-label="기간" data-testid="lookback-periods">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={period === p.id}
              className={`lookback-period lg-chip${period === p.id ? ' active' : ''}`}
              onClick={() => setPeriod(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        {busy ? (
          <CycleLoader size="compact" />
        ) : (
          <LookbackPlayer
            key={`${period}:${slides.map((s) => s.id).join(',')}`}
            slides={slides}
          />
        )}
      </div>

    </>
  );
}
