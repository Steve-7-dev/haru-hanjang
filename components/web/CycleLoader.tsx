const ICONS = ['logo', 'camera', 'sunglasses'] as const;

type CycleIcon = (typeof ICONS)[number];
type Size = 'page' | 'compact';

function CameraGlyph() {
  return (
    <svg className="cycle-loader-svg" viewBox="0 0 64 64" aria-hidden focusable="false">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M18.2 18.4h7.1l2.6-5.1c.4-.8 1.2-1.3 2.1-1.3h8c.9 0 1.7.5 2.1 1.3l2.6 5.1h7.1c4.3 0 7.8 3.5 7.8 7.8v20.2c0 4.3-3.5 7.8-7.8 7.8H18.2c-4.3 0-7.8-3.5-7.8-7.8V26.2c0-4.3 3.5-7.8 7.8-7.8Zm13.8 9.2a10.6 10.6 0 1 0 0 21.2 10.6 10.6 0 0 0 0-21.2Zm0 4.6a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm15.2-8.05a2.15 2.15 0 1 0 0 4.3 2.15 2.15 0 0 0 0-4.3Z"
      />
    </svg>
  );
}

function SunglassesGlyph() {
  return (
    <svg className="cycle-loader-svg" viewBox="0 0 64 64" aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M7.2 27.4c0-3.6 2.7-6.4 6.4-6.8 3.3-.4 8.2-.4 11.4.1 2.2.3 3.8 1.8 4.2 3.8h5.6c.4-2 2-3.5 4.2-3.8 3.2-.5 8.1-.5 11.4-.1 3.7.4 6.4 3.2 6.4 6.8v7.4c0 5.4-3.8 9.4-9.2 9.8-4.2.3-8.1-1.4-10.2-4.6-.8-1.2-1.4-2.6-1.7-4.1h-3.4c-.3 1.5-.9 2.9-1.7 4.1-2.1 3.2-6 4.9-10.2 4.6-5.4-.4-9.2-4.4-9.2-9.8v-7.4Z"
      />
      <path
        fill="currentColor"
        d="M4.4 29.2c-1.5.1-2.5 1.1-2.6 2.4-.1 1.2.7 2.2 1.9 2.4l2.5.3v-5.3l-1.8.2Zm55.2 0 1.8-.2v5.3l2.5-.3c1.2-.2 2-1.2 1.9-2.4-.1-1.3-1.1-2.3-2.6-2.4Z"
      />
    </svg>
  );
}

function LoaderGlyph({ icon, px }: { icon: CycleIcon; px: number }) {
  if (icon === 'logo') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="cycle-loader-logo"
        src="/brand-mark.png"
        alt=""
        width={px}
        height={px}
        decoding="async"
        data-cycle-icon="logo"
      />
    );
  }

  return (
    <span
      className="cycle-loader-glyph"
      style={{ width: px, height: px }}
      data-cycle-icon={icon}
    >
      {icon === 'camera' ? <CameraGlyph /> : <SunglassesGlyph />}
    </span>
  );
}

export function CycleLoader({
  size = 'page',
  label = '불러오는 중…',
  className = '',
}: {
  size?: Size;
  label?: string;
  className?: string;
}) {
  const px = size === 'compact' ? 40 : 72;
  const classes = ['cycle-loader', `cycle-loader-${size}`, className].filter(Boolean).join(' ');

  return (
    <div
      className={classes}
      role="status"
      aria-live="polite"
      aria-label={label}
      data-testid="cycle-loader"
      data-cycle-size={size}
    >
      <div className="cycle-loader-stage" aria-hidden>
        {ICONS.map((icon) => (
          <div key={icon} className={`cycle-loader-frame cycle-loader-frame-${icon}`}>
            <LoaderGlyph icon={icon} px={px} />
          </div>
        ))}
      </div>
      <p className="cycle-loader-label">{label}</p>
    </div>
  );
}

export function PageLoader({ label }: { label?: string }) {
  return (
    <div className="auth-root">
      <CycleLoader label={label} />
    </div>
  );
}
