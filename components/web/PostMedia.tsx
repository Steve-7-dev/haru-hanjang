'use client';

import { useMediaPrefs } from '@/lib/client/mediaPrefs';
import { isVideoContentType } from '@/lib/client/mediaKind';

import { MutedVideo } from './MutedVideo';

type Props = {
  src: string;
  contentType?: string | null;
  className?: string;
  alt?: string;
  /** When true, always render as video (e.g. local blob known to be video). */
  forceVideo?: boolean;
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
  'data-testid': testId,
}: Props) {
  const { feedMuted } = useMediaPrefs();
  const asVideo = forceVideo || isVideoContentType(contentType);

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
      src={src}
      alt={alt}
      data-testid={testId ?? 'post-image'}
    />
  );
}
