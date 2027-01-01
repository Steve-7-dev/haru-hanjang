'use client';

import { cropLayout, filterCss, type CropState, type EditState } from '@/lib/client/imageEdit';

type Props = {
  image: HTMLImageElement;
  crop: CropState;
  view: { w: number; h: number };
  edit?: EditState;
  filter?: string;
  showBackground?: boolean;
  className?: string;
};

export function CropPreview({
  image,
  crop,
  view,
  edit,
  filter,
  showBackground = true,
  className,
}: Props) {
  const layout = cropLayout(image.naturalWidth, image.naturalHeight, view.w, view.h, crop);
  const cssFilter = filter ?? (edit ? filterCss(edit) : 'none');

  return (
    <>
      {showBackground ? <img src={image.src} alt="" draggable={false} className="upload-crop-bg" /> : null}
      <img
        src={image.src}
        alt=""
        draggable={false}
        className={`upload-crop-img${className ? ` ${className}` : ''}`}
        style={{
          width: layout.drawW,
          height: layout.drawH,
          left: layout.cx,
          top: layout.cy,
          transform: `translate(-50%, -50%) rotate(${layout.rotate}deg)`,
          filter: cssFilter,
        }}
      />
    </>
  );
}
