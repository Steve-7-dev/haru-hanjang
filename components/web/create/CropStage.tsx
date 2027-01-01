'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

import { CropPreview } from '@/components/web/create/CropPreview';
import {
  FILTERS,
  clampCrop,
  filterCss,
  minCropScale,
  type CropState,
  type EditState,
} from '@/lib/client/imageEdit';

type Props = {
  image: HTMLImageElement;
  crop: CropState;
  edit: EditState;
  onCropChange: (crop: CropState) => void;
  onEditChange: (edit: EditState) => void;
};

type PinchState = {
  dist: number;
  angle: number;
  scale: number;
  rotate: number;
  offsetX: number;
  offsetY: number;
  midX: number;
  midY: number;
};

function pointerAngle(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

function lockViewportZoom() {
  const meta = document.querySelector('meta[name="viewport"]');
  if (!meta) return () => undefined;
  const previous = meta.getAttribute('content') || '';
  meta.setAttribute(
    'content',
    'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no',
  );
  return () => {
    meta.setAttribute('content', previous);
  };
}

export function CropStage({ image, crop, edit, onCropChange, onEditChange }: Props) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState({ w: 1, h: 1 });
  const [hintVisible, setHintVisible] = useState(true);
  const cropRef = useRef(crop);
  cropRef.current = crop;
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinch = useRef<PinchState | null>(null);

  useEffect(() => lockViewportZoom(), []);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      setView({ w: Math.max(1, rect.width), h: Math.max(1, rect.height) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [image]);

  useEffect(() => {
    if (view.w <= 1) return;
    onCropChange(clampCrop(image.naturalWidth, image.naturalHeight, view.w, view.h, cropRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.w, view.h, image]);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const prevent = (event: Event) => event.preventDefault();
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length >= 1) event.preventDefault();
    };
    node.addEventListener('gesturestart', prevent);
    node.addEventListener('gesturechange', prevent);
    node.addEventListener('gestureend', prevent);
    node.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      node.removeEventListener('gesturestart', prevent);
      node.removeEventListener('gesturechange', prevent);
      node.removeEventListener('gestureend', prevent);
      node.removeEventListener('touchmove', onTouchMove);
    };
  }, []);

  function hideHint() {
    if (hintVisible) setHintVisible(false);
  }

  function applyCrop(next: CropState) {
    onCropChange(clampCrop(image.naturalWidth, image.naturalHeight, view.w, view.h, next));
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    hideHint();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const current = cropRef.current;
    if (pointers.current.size === 1) {
      drag.current = { x: e.clientX, y: e.clientY, ox: current.offsetX, oy: current.offsetY };
      pinch.current = null;
    } else if (pointers.current.size === 2) {
      const pts = [...pointers.current.values()];
      pinch.current = {
        dist: Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
        angle: pointerAngle(pts[0], pts[1]),
        scale: current.scale,
        rotate: current.rotate || 0,
        offsetX: current.offsetX,
        offsetY: current.offsetY,
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
      };
      drag.current = null;
    }
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size >= 2 && pinch.current) {
      const pts = [...pointers.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const angle = pointerAngle(pts[0], pts[1]);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      applyCrop({
        ...cropRef.current,
        scale: pinch.current.scale * (dist / pinch.current.dist),
        rotate: pinch.current.rotate + ((angle - pinch.current.angle) * 180) / Math.PI,
        offsetX: pinch.current.offsetX + (midX - pinch.current.midX),
        offsetY: pinch.current.offsetY + (midY - pinch.current.midY),
      });
      return;
    }

    if (!drag.current) return;
    applyCrop({
      ...cropRef.current,
      offsetX: drag.current.ox + (e.clientX - drag.current.x),
      offsetY: drag.current.oy + (e.clientY - drag.current.y),
    });
  }

  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) drag.current = null;
    if (pointers.current.size === 1) {
      const only = [...pointers.current.values()][0];
      const current = cropRef.current;
      drag.current = { x: only.x, y: only.y, ox: current.offsetX, oy: current.offsetY };
    }
  }

  function rotate90() {
    hideHint();
    applyCrop({ ...cropRef.current, rotate: (cropRef.current.rotate || 0) + 90 });
  }

  const minScale = view.w > 1 ? minCropScale(image.naturalWidth, image.naturalHeight, view.w, view.h, crop.rotate || 0) : 1;

  return (
    <div className="upload-stage upload-stage-enter" data-testid="upload-crop-stage">
      <div
        ref={frameRef}
        className="upload-crop-frame"
        data-testid="upload-crop-frame"
        data-crop-scale={crop.scale.toFixed(3)}
        data-crop-rotate={String(Math.round(crop.rotate || 0))}
        data-crop-min-scale={minScale.toFixed(3)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <CropPreview image={image} crop={crop} view={view} edit={edit} />
        <div className="upload-crop-grid" aria-hidden />
        {hintVisible ? (
          <div className="upload-crop-hint" data-testid="upload-crop-gesture-hint">
            <div className="upload-crop-hint-icons" aria-hidden>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                <path
                  d="M9 4H5v4M15 4h4v4M9 20H5v-4M19 16v4h-4"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M8 12h8M12 8v8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                <path
                  d="M7.5 8.5A6 6 0 0 1 18 12"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path d="M18 8.2V12h-3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <path
                  d="M16.5 15.5A6 6 0 0 1 6 12"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path d="M6 15.8V12h3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <p>두 손가락으로 확대·회전</p>
          </div>
        ) : null}
        <button
          type="button"
          className="upload-crop-rotate"
          data-testid="upload-crop-rotate"
          aria-label="90도 회전"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={rotate90}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M7 8.2A6.2 6.2 0 0 1 18 12"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path d="M18 8v4h-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="7" y="13" width="7" height="7" rx="1.2" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
      </div>

      <div className="upload-filter-row upload-crop-filters" role="list" aria-label="필터 미리보기" data-testid="upload-crop-filters">
        {FILTERS.map((f) => {
          const active = edit.filterId === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="listitem"
              className={`upload-filter${active ? ' active' : ''}`}
              data-testid={`upload-crop-filter-${f.id}`}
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
              <span>{f.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
