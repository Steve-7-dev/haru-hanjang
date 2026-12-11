import type { ReactNode } from 'react';

type Props = {
  children?: ReactNode;
  as?: 'h1' | 'p' | 'span';
  className?: string;
};

/**
 * Shared English script wordmark (Grand Hotel via --font-brand).
 * Use for “One Day One Shot”, Memories, and other brand titles on dark chrome.
 */
export function BrandWordmark({
  children = 'One Day One Shot',
  as: Tag = 'h1',
  className = '',
}: Props) {
  const classes = ['brand-wordmark', className].filter(Boolean).join(' ');
  return <Tag className={classes}>{children}</Tag>;
}
