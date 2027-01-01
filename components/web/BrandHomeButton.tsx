'use client';

import { useRouter } from 'next/navigation';

type Props = {
  className?: string;
  imgClassName?: string;
  size: number;
  testId?: string;
};

export function BrandHomeButton({
  className,
  imgClassName,
  size,
  testId = 'brand-home',
}: Props) {
  const router = useRouter();

  return (
    <button
      type="button"
      className={className ? `brand-home ${className}` : 'brand-home'}
      aria-label="홈으로"
      data-testid={testId}
      onClick={() => router.push('/')}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={imgClassName}
        src="/brand-mark.png"
        alt=""
        width={size}
        height={size}
        decoding="async"
      />
    </button>
  );
}
