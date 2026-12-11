import type { HTMLAttributes, ReactNode } from 'react';

type Props = {
  children?: ReactNode;
  as?: 'h1' | 'p' | 'span';
  className?: string;
} & Omit<HTMLAttributes<HTMLElement>, 'as' | 'children' | 'className'>;

/**
 * Shared English script wordmark (Grand Hotel via --font-brand).
 * Use for “One Day One Shot”, Memories, and other brand titles on dark chrome.
 */
export function BrandWordmark({
  children = 'One Day One Shot',
  as: Tag = 'h1',
  className = '',
  ...rest
}: Props) {
  const classes = ['brand-wordmark', className].filter(Boolean).join(' ');
  return (
    <Tag className={classes} {...rest}>
      {children}
    </Tag>
  );
}
