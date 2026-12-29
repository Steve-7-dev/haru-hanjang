'use client';

import { useCallback, useEffect, useState } from 'react';

import { CycleLoader, type LoaderSize } from '@/components/web/CycleLoader';
import { DayCalendar, type CalendarDay } from '@/components/web/DayCalendar';
import { YearGrass } from '@/components/web/YearGrass';
import { apiGet } from '@/lib/client/api';
import { clientKstYearMonth } from '@/lib/client/calendar';
import { readCache, writeCache } from '@/lib/client/queryCache';

type View = 'month' | 'year';

type Props = {
  userId?: string;
  todayDayKey?: string;
  /** 'page' while the surrounding profile is still loading, so the loader sits mid-screen. */
  loaderSize?: LoaderSize;
};

export function ProfileArchive({ userId, todayDayKey, loaderSize = 'compact' }: Props) {
  const now = clientKstYearMonth();
  const [view, setView] = useState<View>('month');
  const [year, setYear] = useState(now.year);
  const [month, setMonth] = useState(now.month);
  const [days, setDays] = useState<CalendarDay[]>([]);
  const [today, setToday] = useState(todayDayKey || '');
  const [error, setError] = useState('');
  const [privateHidden, setPrivateHidden] = useState(false);
  const [loadedKey, setLoadedKey] = useState('');
  const requestKey = `${view}:${year}:${month}:${userId ?? ''}`;
  const ready = loadedKey === requestKey;

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ year: String(year) });
    if (view === 'month') qs.set('month', String(month));
    if (userId) qs.set('userId', userId);
    const cacheKey = `calendar:${qs.toString()}`;
    const cached = readCache<{
      todayDayKey: string;
      privateHidden?: boolean;
      days: CalendarDay[];
    }>(cacheKey);
    if (cached) {
      setToday(cached.todayDayKey);
      setPrivateHidden(Boolean(cached.privateHidden));
      setDays(cached.days || []);
      setLoadedKey(requestKey);
    }
    const data = await apiGet<{
      todayDayKey: string;
      privateHidden?: boolean;
      days: CalendarDay[];
    }>(`/api/profile/calendar?${qs.toString()}`);
    writeCache(cacheKey, data);
    setToday(data.todayDayKey);
    setPrivateHidden(Boolean(data.privateHidden));
    setDays(data.days || []);
  }, [year, month, view, userId, requestKey]);

  useEffect(() => {
    let cancelled = false;
    void load()
      .then(() => {
        if (!cancelled) setError('');
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '달력을 불러오지 못했어요.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(requestKey);
      });
    return () => {
      cancelled = true;
    };
  }, [load, requestKey]);

  const todayYear = Number((today || `${now.year}`).slice(0, 4));
  const todayMonth = Number((today || `${now.year}-${String(now.month).padStart(2, '0')}`).slice(5, 7));
  const canGoNextMonth = year < todayYear || (year === todayYear && month < todayMonth);
  const canGoNextYear = year < todayYear;

  function shiftMonth(delta: number) {
    let nextMonth = month + delta;
    let nextYear = year;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    if (nextYear > todayYear || (nextYear === todayYear && nextMonth > todayMonth)) return;
    setYear(nextYear);
    setMonth(nextMonth);
  }

  if (privateHidden) {
    return (
      <p className="tagline" data-testid="profile-private-hidden">
        비공개 계정이에요.
      </p>
    );
  }

  return (
    <div className="profile-archive">
      <div className="profile-archive-tabs" role="tablist" aria-label="기록 보기">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'month'}
          className={`lookback-period lg-chip${view === 'month' ? ' active' : ''}`}
          data-testid="archive-view-month"
          onClick={() => setView('month')}
        >
          달력
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'year'}
          className={`lookback-period lg-chip${view === 'year' ? ' active' : ''}`}
          data-testid="archive-view-year"
          onClick={() => setView('year')}
        >
          연간 기록
        </button>
      </div>
      {error ? <p className="auth-error">{error}</p> : null}
      {!ready ? (
        <CycleLoader size={loaderSize} />
      ) : view === 'month' ? (
        <DayCalendar
          year={year}
          month={month}
          todayDayKey={today}
          days={days}
          onPrev={() => shiftMonth(-1)}
          onNext={() => shiftMonth(1)}
          canGoNext={canGoNextMonth}
        />
      ) : (
        <YearGrass
          year={year}
          todayDayKey={today}
          days={days}
          onPrev={() => setYear((y) => y - 1)}
          onNext={() => {
            if (canGoNextYear) setYear((y) => y + 1);
          }}
          canGoNext={canGoNextYear}
          onPickMonth={(nextMonth) => {
            setMonth(nextMonth);
            setView('month');
          }}
        />
      )}
    </div>
  );
}
