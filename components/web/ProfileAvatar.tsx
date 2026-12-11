/** Circular avatar with initial fallback for web profile / stories. */
export function ProfileAvatar({
  name,
  uri,
  size = 86,
  className = '',
}: {
  name: string;
  uri?: string | null;
  size?: number;
  className?: string;
}) {
  const initial = (name || '?').trim().slice(0, 1).toUpperCase() || '?';
  if (uri) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className={`profile-avatar-img ${className}`.trim()}
        src={uri}
        alt=""
        width={size}
        height={size}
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
