'use client';

import { useEffect, useRef, useState } from 'react';

import {
  FILTERS,
  aspectCss,
  aspectRatioValue,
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
}[] = [
  { key: 'brightness', label: '밝기', min: 0.7, max: 1.3, step: 0.01 },
  { key: 'contrast', label: '대비', min: 0.7, max: 1.3, step: 0.01 },
  { key: 'saturation', label: '채도', min: 0.5, max: 1.5, step: 0.01 },
  { key: 'warmth', label: '따뜻함', min: -1, max: 1, step: 0.01 },
  { key: 'structure', label: '구조', min: 0, max: 1, step: 0.01 },
  { key: 'vignette', label: '비네트', min: 0, max: 1, step: 0.01 },
];

export function EditStage({ image, aspect, crop, edit, onEditChange }: Props) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState({ w: 1, h: 1 });
  const [tab, setTab] = useState<Tab>('filters');
  const [comparing, setComparing] = useState(false);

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

  return (
    <div className="upload-stage upload-stage-enter" data-testid="upload-edit-stage">
      <div
        ref={frameRef}
        className="upload-crop-frame upload-edit-frame"
        style={{ aspectRatio: aspectCss(aspect, image.naturalWidth, image.naturalHeight) }}
        onPointerDown={() => setComparing(true)}
        onPointerUp={() => setComparing(false)}
        onPointerLeave={() => setComparing(false)}
        onPointerCancel={() => setComparing(false)}
        data-testid="upload-edit-preview"
      >
        <img
          src={image.src}
          alt=""
          draggable={false}
          className="upload-crop-img"
          style={{
            width: layout.drawW,
            height: layout.drawH,
            transform: `translate(${layout.x}px, ${layout.y}px) rotate(${rot}deg)`,
            filter: filterCss(edit, { compareOriginal: comparing }),
            transition: comparing ? 'none' : 'filter 160ms ease',
          }}
        />
        <p className="upload-compare-hint">{comparing ? '원본' : '길게 눌러 원본 비교'}</p>
      </div>

      <div className="upload-edit-tabs" role="tablist" aria-label="편집">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'filters'}
          className={`upload-edit-tab${tab === 'filters' ? ' active' : ''}`}
          onClick={() => setTab('filters')}
        >
          필터
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'adjust'}
          className={`upload-edit-tab${tab === 'adjust' ? ' active' : ''}`}
          onClick={() => setTab('adjust')}
        >
          조정
        </button>
      </div>

      <div className="upload-tools">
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
              <label className="upload-slider-label">
                필터 강도
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={edit.filterStrength}
                  aria-label="필터 강도"
                  onChange={(e) =>
                    onEditChange({ ...edit, filterStrength: Number(e.target.value) })
                  }
                />
              </label>
            ) : null}
          </>
        ) : (
          <>
            <div className="upload-adjust-actions">
              <button
                type="button"
                className="upload-chip"
                onClick={() => onEditChange({ ...edit, rotate: (edit.rotate + 90) % 360 })}
              >
                회전 {edit.rotate}°
              </button>
            </div>
            {ADJUST_SLIDERS.map((s) => (
              <label key={s.key} className="upload-slider-label">
                <span className="upload-slider-row">
                  {s.label}
                  {Math.abs((edit[s.key] as number) - (s.key === 'warmth' ? 0 : s.key === 'structure' || s.key === 'vignette' ? 0 : 1)) >
                  0.02 ? (
                    <span className="upload-dot inline" aria-hidden />
                  ) : null}
                </span>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={edit[s.key] as number}
                  aria-label={s.label}
                  onChange={(e) => onEditChange({ ...edit, [s.key]: Number(e.target.value) })}
                />
              </label>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
