'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

import {
  aspectCss,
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
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinch = useRef<{ dist: number; scale: number } | null>(null);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, w / aspectRatioValue(aspect, image.naturalWidth, image.naturalHeight));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.w, view.h, aspect, image]);

  const layout = coverLayout(image.naturalWidth, image.naturalHeight, view.w, view.h, crop);

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) {
      drag.current = { x: e.clientX, y: e.clientY, ox: crop.offsetX, oy: crop.offsetY };
      pinch.current = null;
    } else if (pointers.current.size === 2) {
      const pts = [...pointers.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinch.current = { dist: Math.max(1, dist), scale: crop.scale };
      drag.current = null;
    }
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size >= 2 && pinch.current) {
      const pts = [...pointers.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const nextScale = pinch.current.scale * (dist / pinch.current.dist);
      onCropChange(
        clampCrop(image.naturalWidth, image.naturalHeight, view.w, view.h, {
          ...crop,
          scale: nextScale,
        }),
      );
      return;
    }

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

  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) drag.current = null;
    if (pointers.current.size === 1) {
      const only = [...pointers.current.values()][0];
      drag.current = { x: only.x, y: only.y, ox: crop.offsetX, oy: crop.offsetY };
    }
  }

  return (
    <div className="upload-stage upload-stage-enter" data-testid="upload-crop-stage">
      <div
        ref={frameRef}
        className="upload-crop-frame"
        style={{ aspectRatio: aspectCss(aspect, image.naturalWidth, image.naturalHeight) }}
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

      <div className="upload-tools lg">
        <div className="upload-aspect-row" role="group" aria-label="비율">
          {(
            [
              ['1:1', '정사각'],
              ['4:5', '세로'],
              ['original', '원본'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`upload-chip lg-chip${aspect === id ? ' active' : ''}`}
              onClick={() => onAspectChange(id)}
            >
              {label}
            </button>
          ))}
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
        <p className="upload-hint">드래그로 이동 · 핀치로 확대</p>
      </div>
    </div>
  );
}
