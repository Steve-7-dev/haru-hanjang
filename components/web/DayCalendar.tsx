'use client';

import Link from 'next/link';

import {
  daysInMonth,
  monthLabel,
  sundayIndex,
  WEEKDAYS_KO,
} from '@/lib/client/calendar';
import { withMediaWidth } from '@/lib/client/mediaUrl';

export type CalendarDayPost = {
  id: string;
  dayKey: string;
  imageUri: string;
  contentType?: string;
  confirmed?: boolean;
};

export type CalendarDay = {
  dayKey: string;
  post: CalendarDayPost | null;
};

type Props = {
  year: number;
  month: number;
  todayDayKey: string;
  days: CalendarDay[];
  onPrev: () => void;
  onNext: () => void;
  canGoNext: boolean;
};

export function DayCalendar({
  year,
  month,
  todayDayKey,
  days,
  onPrev,
  onNext,
  canGoNext,
}: Props) {
  const byDay = new Map(days.map((d) => [d.dayKey, d.post]));
  const firstKey = `${year}-${String(month).padStart(2, '0')}-01`;
  const lead = sundayIndex(firstKey);
  const last = daysInMonth(year, month);
  const cells: { dayKey: string | null; dayNum: number | null }[] = [];
  for (let i = 0; i < lead; i += 1) cells.push({ dayKey: null, dayNum: null });
  for (let d = 1; d <= last; d += 1) {
    const dayKey = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ dayKey, dayNum: d });
  }

  return (
    <section className="day-calendar" data-testid="profile-calendar">
      <div className="day-calendar-nav">
        <button type="button" className="day-calendar-nav-btn lg-control" onClick={onPrev} aria-label="이전 달" data-testid="calendar-prev">
          ‹
        </button>
        <h2 className="day-calendar-title" data-testid="calendar-month-label">
          {monthLabel(year, month)}
        </h2>
        <button
          type="button"
          className="day-calendar-nav-btn lg-control"
          onClick={onNext}
          aria-label="다음 달"
          data-testid="calendar-next"
          disabled={!canGoNext}
        >
          ›
        </button>
      </div>
      <div className="day-calendar-weekdays" aria-hidden>
        {WEEKDAYS_KO.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="day-calendar-grid" data-testid="profile-grid">
        {cells.map((cell, idx) => {
          if (!cell.dayKey || cell.dayNum == null) {
            return <div key={`empty-${idx}`} className="day-calendar-cell is-pad" />;
          }
          const post = byDay.get(cell.dayKey) ?? null;
          const confirmedPost = post?.confirmed ? post : null;
          const isToday = cell.dayKey === todayDayKey;
          const isFuture = cell.dayKey > todayDayKey;
          const className = [
            'day-calendar-cell',
            confirmedPost ? 'has-shot' : 'is-empty',
            isToday ? 'is-today' : '',
            isFuture ? 'is-future' : '',
          ]
            .filter(Boolean)
            .join(' ');

          if (confirmedPost) {
            return (
              <Link
                key={cell.dayKey}
                href={`/comments/${confirmedPost.id}`}
                className={className}
                aria-label={`${cell.dayKey} 하루한장`}
                data-testid="calendar-day-shot"
                data-day={cell.dayKey}
                data-confirmed="1"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="day-calendar-media"
                  src={withMediaWidth(confirmedPost.imageUri, 128)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  data-testid="calendar-day-thumb"
                />
                <span className="day-calendar-scrim" aria-hidden />
                <span className="day-calendar-num">{cell.dayNum}</span>
              </Link>
            );
          }

          if (isToday) {
            return (
              <Link
                key={cell.dayKey}
                href="/create"
                className={className}
                aria-label="오늘 한 장 저장하기"
                data-testid="calendar-today-empty"
                data-day={cell.dayKey}
              >
                <span className="day-calendar-num">{cell.dayNum}</span>
              </Link>
            );
          }

          return (
            <div
              key={cell.dayKey}
              className={className}
              data-testid="calendar-day-empty"
              data-day={cell.dayKey}
            >
              <span className="day-calendar-num">{cell.dayNum}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
