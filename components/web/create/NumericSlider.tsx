'use client';

import { useEffect, useId, useState } from 'react';

import {
  clampNumber,
  formatEditNumber,
  parseEditNumber,
  snapToStep,
} from '@/lib/client/imageEdit';

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  dirty?: boolean;
  testId?: string;
};

export function NumericSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  dirty = false,
  testId,
}: Props) {
  const id = useId();
  const inputId = `${id}-num`;
  const [draft, setDraft] = useState(() => formatEditNumber(value, step));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatEditNumber(value, step));
    }
  }, [value, step, focused]);

  const commit = (next: number) => {
    const snapped = snapToStep(next, min, max, step);
    onChange(snapped);
    setDraft(formatEditNumber(snapped, step));
  };

  const nudge = (dir: -1 | 1) => {
    commit(clampNumber(value + dir * step, min, max));
  };

  return (
    <div className="upload-numeric" data-testid={testId}>
      <div className="upload-numeric-head">
        <label className="upload-numeric-label" htmlFor={inputId}>
          <span className="upload-slider-row">
            {label}
            {dirty ? <span className="upload-dot inline" aria-hidden /> : null}
          </span>
        </label>
        <div className="upload-numeric-entry">
          <button
            type="button"
            className="upload-numeric-step lg-control"
            aria-label={`${label} 감소`}
            onClick={() => nudge(-1)}
            disabled={value <= min + 1e-9}
          >
            −
          </button>
          <input
            id={inputId}
            className="upload-numeric-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            aria-label={`${label} 값`}
            value={draft}
            onFocus={() => setFocused(true)}
            onChange={(e) => {
              const raw = e.target.value;
              setDraft(raw);
              const parsed = parseEditNumber(raw, min, max, step);
              if (parsed != null) onChange(parsed);
            }}
            onBlur={() => {
              setFocused(false);
              const parsed = parseEditNumber(draft, min, max, step);
              if (parsed != null) {
                commit(parsed);
              } else {
                setDraft(formatEditNumber(value, step));
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.target as HTMLInputElement).blur();
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                nudge(1);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                nudge(-1);
              }
            }}
          />
          <button
            type="button"
            className="upload-numeric-step lg-control"
            aria-label={`${label} 증가`}
            onClick={() => nudge(1)}
            disabled={value >= max - 1e-9}
          >
            +
          </button>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => commit(Number(e.target.value))}
      />
    </div>
  );
}
