'use client';

import { useMediaPrefs } from '@/lib/client/mediaPrefs';
import { isVideoContentType } from '@/lib/client/mediaKind';
import { withMediaWidth, type MediaWidth } from '@/lib/client/mediaUrl';

import { MutedVideo } from './MutedVideo';

type Props = {
  src: string;
  contentType?: string | null;
  className?: string;
  alt?: string;
  /** When true, always render as video (e.g. local blob known to be video). */
  forceVideo?: boolean;
  widthHint?: MediaWidth | 'full';
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  'data-testid'?: string;
};

/**
 * Feed / detail / preview media: images stay <img>; videos use muted-by-default player.
 */
export function PostMedia({
  src,
  contentType,
  className,
  alt = '',
  forceVideo = false,
  widthHint = 'full',
  loading = 'lazy',
  fetchPriority,
  'data-testid': testId,
}: Props) {
  const { feedMuted } = useMediaPrefs();
  const asVideo = forceVideo || isVideoContentType(contentType);
  const resolved = widthHint === 'full' ? src : withMediaWidth(src, widthHint);

  if (asVideo) {
    return (
      <MutedVideo
        key={feedMuted ? 'muted' : 'sound'}
        src={src}
        className={className ?? 'post-img post-video'}
        defaultMuted={feedMuted}
        data-testid={testId ?? 'post-video'}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={className ?? 'post-img'}
      src={resolved}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      data-testid={testId ?? 'post-image'}
    />
  );
}
