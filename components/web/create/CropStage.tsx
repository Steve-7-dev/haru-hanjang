'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

import {
  aspectRatioValue,
  clampCrop,
  coverLayout,
  type AspectMode,
  type CropState,
} from '@/lib/client/imageEdit';

type Props = {
  image: HTMLImageElement;
  aspect: AspectMode;
  crop: CropState;
  onAspectChange: (aspect: AspectMode) => void;
  onCropChange: (crop: CropState) => void;
};

export function CropStage({ image, aspect, crop, onAspectChange, onCropChange }: Props) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState({ w: 1, h: 1 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, w / aspectRatioValue(aspect));
      setView({ w, h });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [aspect, image]);

  useEffect(() => {
    if (view.w <= 1) return;
    onCropChange(clampCrop(image.naturalWidth, image.naturalHeight, view.w, view.h, crop));
    // Clamp once when viewport/aspect changes; avoid depending on crop to prevent loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.w, view.h, aspect, image]);

  const layout = coverLayout(image.naturalWidth, image.naturalHeight, view.w, view.h, crop);

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: crop.offsetX, oy: crop.offsetY };
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    onCropChange(
      clampCrop(image.naturalWidth, image.naturalHeight, view.w, view.h, {
        scale: crop.scale,
        offsetX: drag.current.ox + dx,
        offsetY: drag.current.oy + dy,
      }),
    );
  }

  function onPointerUp() {
    drag.current = null;
  }

  return (
    <div className="upload-stage" data-testid="upload-crop-stage">
      <div
        ref={frameRef}
        className="upload-crop-frame"
        style={{ aspectRatio: aspect === '1:1' ? '1 / 1' : '4 / 5' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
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
          }}
        />
        <div className="upload-crop-grid" aria-hidden />
      </div>

      <div className="upload-tools">
        <div className="upload-aspect-row" role="group" aria-label="비율">
          <button
            type="button"
            className={`upload-chip${aspect === '1:1' ? ' active' : ''}`}
            onClick={() => onAspectChange('1:1')}
          >
            1:1
          </button>
          <button
            type="button"
            className={`upload-chip${aspect === '4:5' ? ' active' : ''}`}
            onClick={() => onAspectChange('4:5')}
          >
            4:5
          </button>
        </div>
        <label className="upload-slider-label">
          확대
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={crop.scale}
            aria-label="확대"
            onChange={(e) =>
              onCropChange(
                clampCrop(image.naturalWidth, image.naturalHeight, view.w, view.h, {
                  ...crop,
                  scale: Number(e.target.value),
                }),
              )
            }
          />
        </label>
        <p className="upload-hint">드래그로 위치를 옮겨 보세요</p>
      </div>
    </div>
  );
}
