const STAGES = [
  { id: 'bg', src: '/brand-mark-bg.png' },
  { id: 'glasses', src: '/brand-mark-glasses.png' },
  { id: 'logo', src: '/brand-mark.png' },
] as const;

/** `page` centers on the viewport; `compact` centers inside its own section. */
export type LoaderSize = 'page' | 'compact';

export function CycleLoader({
  size = 'page',
  label = '불러오는 중…',
}: {
  size?: LoaderSize;
  label?: string;
}) {
  return (
    <div
      className={`cycle-loader cycle-loader-${size}`}
      role="status"
      aria-live="polite"
      aria-label={label}
      data-testid="cycle-loader"
      data-cycle-size={size}
    >
      <div className="cycle-loader-disc" data-testid="cycle-loader-disc" aria-hidden>
        {STAGES.map(({ id, src }) => (
          <div key={id} className={`cycle-loader-frame cycle-loader-frame-${id}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="cycle-loader-logo"
              src={src}
              alt=""
              decoding="async"
              fetchPriority="low"
              data-cycle-icon={id}
            />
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
