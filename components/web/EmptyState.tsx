import Link from 'next/link';

type EmptyStateProps = {
  title: string;
  subtext: string;
  /** Primary circular + goes to upload by default */
  uploadHref?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  testId?: string;
};

export function EmptyState({
  title,
  subtext,
  uploadHref = '/create',
  secondaryHref,
  secondaryLabel,
  testId = 'empty-state',
}: EmptyStateProps) {
  return (
    <div className="empty-state" data-testid={testId}>
      <Link
        href={uploadHref}
        className="empty-upload-btn"
        aria-label="업로드"
        data-testid="empty-upload-btn"
      >
        <span aria-hidden>+</span>
      </Link>
      <h2 className="empty-title">{title}</h2>
      <p className="empty-subtext">{subtext}</p>
      {secondaryHref && secondaryLabel ? (
        <Link
          href={secondaryHref}
          className="empty-secondary"
          data-testid="empty-secondary-link"
        >
          {secondaryLabel}
        </Link>
      ) : null}
    </div>
  );
}
