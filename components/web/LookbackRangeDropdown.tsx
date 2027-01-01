'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { announceGlassDropdown, subscribeGlassDropdown } from '@/lib/client/glassDropdown';

export type LookbackPreset = 'week' | 'month' | 'all' | 'custom';

const OPTIONS: { id: Exclude<LookbackPreset, 'custom'>; label: string }[] = [
  { id: 'week', label: '일주일' },
  { id: 'month', label: '한 달' },
  { id: 'all', label: '전체' },
];

const LABELS: Record<LookbackPreset, string> = {
  week: '일주일',
  month: '한 달',
  all: '전체',
  custom: '직접 설정',
};

type Props = {
  value: LookbackPreset;
  onSelect: (id: Exclude<LookbackPreset, 'custom'>) => void;
};

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg className={open ? 'open' : ''} viewBox="0 0 24 24" aria-hidden>
      <path
        d="M6 9.5 12 15.5 18 9.5"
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
        d="M5.5 12.5 10 17l8.5-9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LookbackRangeDropdown({ value, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  const dropdownId = useId();

  function closeMenu() {
    setOpen(false);
  }

  function openMenu() {
    announceGlassDropdown(dropdownId);
    setOpen(true);
  }

  useEffect(() => subscribeGlassDropdown(dropdownId, closeMenu), [dropdownId]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeMenu();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`lookback-bgm-dropdown lookback-range-dropdown menu-down${open ? ' is-open' : ''}`}
      data-testid="lookback-preset"
      data-open={open ? 'true' : 'false'}
      data-preset={value}
    >
      <button
        type="button"
        className="lookback-bgm-dropdown-trigger lg"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`기간 ${LABELS[value]}`}
        data-testid="lookback-preset-trigger"
        onClick={() => {
          if (open) closeMenu();
          else openMenu();
        }}
      >
        <span>{LABELS[value]}</span>
        <ChevronIcon open={open} />
      </button>
      {open ? (
        <div
          id={listId}
          className="lookback-bgm-dropdown-menu lg-menu"
          role="listbox"
          aria-label="기간"
          data-testid="lookback-preset-menu"
        >
          {OPTIONS.map((option) => {
            const selected = option.id === value;
            return (
              <div
                key={option.id}
                className={`lookback-bgm-dropdown-row${selected ? ' active' : ''}`}
                role="option"
                aria-selected={selected}
              >
                <button
                  type="button"
                  className="lookback-bgm-dropdown-select"
                  data-testid={`lookback-preset-${option.id}`}
                  onClick={() => {
                    closeMenu();
                    onSelect(option.id);
                  }}
                >
                  <span>{option.label}</span>
                  {selected ? <CheckIcon /> : null}
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
