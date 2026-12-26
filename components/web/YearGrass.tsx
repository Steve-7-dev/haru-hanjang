'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';

import { daysInMonth, monthLabel, sundayIndex } from '@/lib/client/calendar';

import type { CalendarDay } from './DayCalendar';

type Props = {
  year: number;
  todayDayKey: string;
  days: CalendarDay[];
  onPrev: () => void;
  onNext: () => void;
  canGoNext: boolean;
  onPickMonth: (month: number) => void;
};

export function YearGrass({
  year,
  todayDayKey,
  days,
  onPrev,
  onNext,
  canGoNext,
  onPickMonth,
}: Props) {
  const posted = new Map(
    days.filter((d) => d.post?.confirmed).map((d) => [d.dayKey, d.post]),
  );
  const currentMonth = Number(todayDayKey.slice(5, 7)) || 1;
  const currentRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [year, todayDayKey]);

  return (
    <section className="year-grass" data-testid="profile-year-grass">
      <div className="day-calendar-nav">
        <button type="button" className="day-calendar-nav-btn lg-control" onClick={onPrev} aria-label="이전 해" data-testid="year-prev">
          ‹
        </button>
        <h2 className="day-calendar-title" data-testid="calendar-year-label">
          {year}년
        </h2>
        <button
          type="button"
          className="day-calendar-nav-btn lg-control"
          onClick={onNext}
          aria-label="다음 해"
          data-testid="year-next"
          disabled={!canGoNext}
        >
          ›
        </button>
      </div>
      <div className="year-grass-months">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => {
          const firstKey = `${year}-${String(month).padStart(2, '0')}-01`;
          const lead = sundayIndex(firstKey);
          const last = daysInMonth(year, month);
          return (
            <button
              key={month}
              type="button"
              ref={month === currentMonth && String(year) === todayDayKey.slice(0, 4) ? currentRef : undefined}
              className="year-grass-month"
              onClick={() => onPickMonth(month)}
              data-testid={`year-month-${month}`}
            >
              <span className="year-grass-month-label">{monthLabel(year, month).replace(`${year}년 `, '')}</span>
              <span className="year-grass-mini">
                {Array.from({ length: lead }, (_, pad) => (
                  <i key={`p-${pad}`} className="year-grass-dot is-pad" />
                ))}
                {Array.from({ length: last }, (_, d) => {
                  const dayNum = d + 1;
                  const dayKey = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                  const post = posted.get(dayKey);
                  const future = dayKey > todayDayKey;
                  const cls = [
                    'year-grass-dot',
                    post ? 'has-shot' : '',
                    dayKey === todayDayKey ? 'is-today' : '',
                    future ? 'is-future' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  if (post) {
                    return (
                      <Link
                        key={dayKey}
                        href={`/comments/${post.id}`}
                        className={cls}
                        aria-label={`${dayKey} 하루한장`}
                        onClick={(e) => e.stopPropagation()}
                        data-testid="year-grass-shot"
                      />
                    );
                  }
                  return <i key={dayKey} className={cls} />;
                })}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
