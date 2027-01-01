import { withMediaWidth } from '@/lib/client/mediaUrl';

/** Circular avatar with initial fallback for web profile / stories. */
export function ProfileAvatar({
  name,
  uri,
  size = 86,
  className = '',
  loading = 'lazy',
}: {
  name: string;
  uri?: string | null;
  size?: number;
  className?: string;
  loading?: 'lazy' | 'eager';
}) {
  const initial = (name || '?').trim().slice(0, 1).toUpperCase() || '?';
  if (uri) {
    const src = uri.includes('/api/avatars/') ? withMediaWidth(uri, size > 64 ? 256 : 128) : uri;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className={`profile-avatar-img ${className}`.trim()}
        src={src}
        alt=""
        width={size}
        height={size}
        loading={loading}
        decoding="async"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className={`profile-avatar-fallback ${className}`.trim()}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden
    >
      {initial}
    </span>
  );
}
