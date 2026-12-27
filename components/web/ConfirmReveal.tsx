'use client';

import { useEffect, useRef } from 'react';

import { withMediaWidth } from '@/lib/client/mediaUrl';

type Props = {
  imageUri: string | null;
  onDone: () => void;
};

export function ConfirmReveal({ imageUri, onDone }: Props) {
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const t = window.setTimeout(() => onDoneRef.current(), 1800);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="confirm-reveal" data-testid="confirm-reveal" role="status" aria-live="polite">
      <div className="confirm-reveal-film">
        {imageUri ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="confirm-reveal-photo"
            src={withMediaWidth(imageUri, 640)}
            alt=""
            decoding="async"
          />
        ) : (
          <div className="confirm-reveal-photo is-fallback" />
        )}
        <div className="confirm-reveal-wash" />
        <div className="confirm-reveal-stamp" data-testid="confirm-reveal-stamp">
          오늘의 한 장
        </div>
      </div>
      <p className="confirm-reveal-copy">오늘의 기록이 잠겼어요</p>
    </div>
  );
}
