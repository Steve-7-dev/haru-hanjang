const STAGES = ['bg', 'glasses', 'logo'] as const;

type Stage = (typeof STAGES)[number];
type Size = 'page' | 'compact';

const STAGE_SRC: Record<Stage, string> = {
  bg: '/brand-mark-bg.png',
  glasses: '/brand-mark-glasses.png',
  logo: '/brand-mark.png',
};

function StageMark({ stage, px }: { stage: Stage; px: number }) {
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="cycle-loader-logo"
      src={STAGE_SRC[stage]}
      alt=""
      width={px}
      height={px}
      decoding="async"
      data-cycle-icon={stage}
    />
  );

  if (stage !== 'glasses') return image;

  return (
    <span className="cycle-loader-glasses-tile" style={{ width: px, height: px }}>
      {image}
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
        {STAGES.map((stage) => (
          <div key={stage} className={`cycle-loader-frame cycle-loader-frame-${stage}`}>
            <StageMark stage={stage} px={px} />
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
