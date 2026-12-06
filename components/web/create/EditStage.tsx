'use client';

import { useEffect, useRef, useState } from 'react';

import {
  FILTERS,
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

export function EditStage({ image, aspect, crop, edit, onEditChange }: Props) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState({ w: 1, h: 1 });

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      setView({ w: rect.width, h: rect.width / aspectRatioValue(aspect) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [aspect]);

  const layout = coverLayout(image.naturalWidth, image.naturalHeight, view.w, view.h, crop);

  return (
    <div className="upload-stage" data-testid="upload-edit-stage">
      <div
        ref={frameRef}
        className="upload-crop-frame upload-edit-frame"
        style={{ aspectRatio: aspect === '1:1' ? '1 / 1' : '4 / 5' }}
      >
        <img
          src={image.src}
          alt=""
          draggable={false}
          className="upload-crop-img"
          style={{
            width: layout.drawW,
            height: layout.drawH,
            transform: `translate(${layout.x}px, ${layout.y}px)`,
            filter: filterCss(edit),
          }}
        />
      </div>

      <div className="upload-tools">
        <div className="upload-filter-row" role="list" aria-label="필터">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="listitem"
              className={`upload-filter${edit.filterId === f.id ? ' active' : ''}`}
              onClick={() => onEditChange({ ...edit, filterId: f.id })}
            >
              <span
                className="upload-filter-swatch"
                style={{
                  backgroundImage: `url(${image.src})`,
                  filter: filterCss({ filterId: f.id, brightness: edit.brightness }),
                }}
              />
              <span>{f.label}</span>
            </button>
          ))}
        </div>
        <label className="upload-slider-label">
          밝기
          <input
            type="range"
            min={0.7}
            max={1.3}
            step={0.01}
            value={edit.brightness}
            aria-label="밝기"
            onChange={(e) => onEditChange({ ...edit, brightness: Number(e.target.value) })}
          />
        </label>
      </div>
    </div>
  );
}
