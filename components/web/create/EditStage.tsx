'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

import { NumericSlider } from '@/components/web/create/NumericSlider';
import {
  FILTERS,
  aspectCss,
  aspectRatioValue,
  clampSplitPercent,
  coverLayout,
  filterCss,
  type AspectMode,
  type CropState,
  type EditState,
} from '@/lib/client/imageEdit';

type Props = {
  image: HTMLImageElement;
  aspect: AspectMode;
  crop: CropState;
  edit: EditState;
  onEditChange: (edit: EditState) => void;
};

type Tab = 'filters' | 'adjust';

const ADJUST_SLIDERS: {
  key: keyof Pick<
    EditState,
    'brightness' | 'contrast' | 'saturation' | 'warmth' | 'structure' | 'vignette'
  >;
  label: string;
  min: number;
  max: number;
  step: number;
  neutral: number;
}[] = [
  { key: 'brightness', label: '밝기', min: 0.7, max: 1.3, step: 0.01, neutral: 1 },
  { key: 'contrast', label: '대비', min: 0.7, max: 1.3, step: 0.01, neutral: 1 },
  { key: 'saturation', label: '채도', min: 0.5, max: 1.5, step: 0.01, neutral: 1 },
  { key: 'warmth', label: '따뜻함', min: -1, max: 1, step: 0.01, neutral: 0 },
  { key: 'structure', label: '구조', min: 0, max: 1, step: 0.01, neutral: 0 },
  { key: 'vignette', label: '비네트', min: 0, max: 1, step: 0.01, neutral: 0 },
];

function isDirty(value: number, neutral: number): boolean {
  return Math.abs(value - neutral) > 0.02;
}

export function EditStage({ image, aspect, crop, edit, onEditChange }: Props) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState({ w: 1, h: 1 });
  const [tab, setTab] = useState<Tab>('filters');
  const [compareOn, setCompareOn] = useState(false);
  const [split, setSplit] = useState(50);
  const draggingRef = useRef(false);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      setView({
        w: rect.width,
        h: rect.width / aspectRatioValue(aspect, image.naturalWidth, image.naturalHeight),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [aspect, image]);

  const layout = coverLayout(image.naturalWidth, image.naturalHeight, view.w, view.h, crop);
  const rot = ((edit.rotate % 360) + 360) % 360;

  const imgStyle = {
    width: layout.drawW,
    height: layout.drawH,
    transform: `translate(${layout.x}px, ${layout.y}px) rotate(${rot}deg)`,
  } as const;

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const node = frameRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(clampSplitPercent(pct));
  }, []);

  const endDrag = useCallback(() => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    document.body.style.overflow = '';
    document.body.style.touchAction = '';
  }, []);

  useEffect(() => {
    if (!compareOn) return;

    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      e.preventDefault();
      updateSplitFromClientX(e.clientX);
    };
    const onUp = () => endDrag();

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      endDrag();
    };
  }, [compareOn, endDrag, updateSplitFromClientX]);

  const startDrag = (e: ReactPointerEvent) => {
    if (!compareOn) return;
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    updateSplitFromClientX(e.clientX);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const toggleCompare = () => {
    setCompareOn((on) => {
      if (!on) setSplit(50);
      return !on;
    });
  };

  return (
    <div className="upload-stage upload-stage-enter" data-testid="upload-edit-stage">
      <div
        ref={frameRef}
        className={`upload-crop-frame upload-edit-frame${compareOn ? ' comparing' : ''}`}
        style={{ aspectRatio: aspectCss(aspect, image.naturalWidth, image.naturalHeight) }}
        data-testid="upload-edit-preview"
        data-compare={compareOn ? 'on' : 'off'}
        data-split={Math.round(split)}
      >
        {compareOn ? (
          <>
            <img
              src={image.src}
              alt=""
              draggable={false}
              className="upload-crop-img"
              style={{ ...imgStyle, filter: 'none' }}
              data-testid="upload-compare-original"
            />
            <div
              className="upload-compare-edited"
              style={{ clipPath: `inset(0 0 0 ${split}%)` }}
              data-testid="upload-compare-edited"
            >
              <img
                src={image.src}
                alt=""
                draggable={false}
                className="upload-crop-img"
                style={{ ...imgStyle, filter: filterCss(edit) }}
              />
            </div>
            <div
              className="upload-compare-divider"
              style={{ left: `${split}%` }}
              onPointerDown={startDrag}
              role="slider"
              aria-label="원본 비교 분할"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(split)}
              data-testid="upload-compare-divider"
            >
              <span className="upload-compare-handle" aria-hidden />
            </div>
            <span className="upload-compare-label lg-scrim left" aria-hidden>
              원본
            </span>
            <span className="upload-compare-label lg-scrim right" aria-hidden>
              수정본
            </span>
          </>
        ) : (
          <img
            src={image.src}
            alt=""
            draggable={false}
            className="upload-crop-img"
            style={{
              ...imgStyle,
              filter: filterCss(edit),
              transition: 'filter 160ms ease',
            }}
          />
        )}
      </div>

      <div className="upload-compare-bar">
        <button
          type="button"
          className={`upload-chip lg-chip${compareOn ? ' active' : ''}`}
          aria-pressed={compareOn}
          onClick={toggleCompare}
          data-testid="upload-compare-toggle"
        >
          원본 비교
        </button>
      </div>

      <div className="upload-edit-tabs lg" role="tablist" aria-label="편집">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'filters'}
          className={`upload-edit-tab lg-chip${tab === 'filters' ? ' active' : ''}`}
          onClick={() => setTab('filters')}
        >
          필터
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'adjust'}
          className={`upload-edit-tab lg-chip${tab === 'adjust' ? ' active' : ''}`}
          onClick={() => setTab('adjust')}
        >
          조정
        </button>
      </div>

      <div className="upload-tools lg">
        {tab === 'filters' ? (
          <>
            <div className="upload-filter-row" role="list" aria-label="필터">
              {FILTERS.map((f) => {
                const active = edit.filterId === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="listitem"
                    className={`upload-filter${active ? ' active' : ''}`}
                    onClick={() =>
                      onEditChange({
                        ...edit,
                        filterId: f.id,
                        filterStrength: f.id === 'original' ? 1 : edit.filterStrength || 1,
                      })
                    }
                  >
                    <span
                      className="upload-filter-swatch"
                      style={{
                        backgroundImage: `url(${image.src})`,
                        filter: filterCss({ ...edit, filterId: f.id, filterStrength: 1 }),
                      }}
                    />
                    <span>
                      {f.label}
                      {active && f.id !== 'original' ? ' ·' : ''}
                    </span>
                    {active && f.id !== 'original' ? <span className="upload-dot" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
            {edit.filterId !== 'original' ? (
              <NumericSlider
                label="필터 강도"
                value={edit.filterStrength}
                min={0}
                max={1}
                step={0.01}
                dirty={isDirty(edit.filterStrength, 1)}
                testId="upload-filter-strength"
                onChange={(filterStrength) => onEditChange({ ...edit, filterStrength })}
              />
            ) : null}
          </>
        ) : (
          <>
            <div className="upload-adjust-actions">
              <button
                type="button"
                className="upload-chip lg-chip"
                onClick={() => onEditChange({ ...edit, rotate: (edit.rotate + 90) % 360 })}
              >
                회전 {edit.rotate}°
              </button>
            </div>
            {ADJUST_SLIDERS.map((s) => (
              <NumericSlider
                key={s.key}
                label={s.label}
                value={edit[s.key] as number}
                min={s.min}
                max={s.max}
                step={s.step}
                dirty={isDirty(edit[s.key] as number, s.neutral)}
                testId={`upload-adjust-${s.key}`}
                onChange={(next) => onEditChange({ ...edit, [s.key]: next })}
              />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
