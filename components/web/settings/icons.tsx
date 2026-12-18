type IconName =
  | 'user'
  | 'moon'
  | 'bell'
  | 'bookmark'
  | 'film'
  | 'lock'
  | 'ban'
  | 'chat'
  | 'heart'
  | 'image'
  | 'shield'
  | 'doc'
  | 'info';

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export function SettingsIcon({ name }: { name: IconName }) {
  return (
    <svg className="settings-icon" viewBox="0 0 24 24" aria-hidden>
      {name === 'user' ? (
        <>
          <circle cx="12" cy="8.5" r="3.1" {...stroke} />
          <path d="M5.8 19.2a6.2 6.2 0 0 1 12.4 0" {...stroke} />
        </>
      ) : null}
      {name === 'moon' ? <path d="M16.2 14.6A6.4 6.4 0 0 1 9.5 4.4 6.7 6.7 0 1 0 16.2 14.6Z" {...stroke} /> : null}
      {name === 'bell' ? (
        <>
          <path d="M6.2 16.5h11.6l-1.2-1.6V10a4.6 4.6 0 0 0-9.2 0v4.9L6.2 16.5Z" {...stroke} />
          <path d="M10 18.2a2 2 0 0 0 4 0" {...stroke} />
        </>
      ) : null}
      {name === 'bookmark' ? <path d="M7 4.8h10a1 1 0 0 1 1 1V20l-6-3.2L6 20V5.8a1 1 0 0 1 1-1Z" {...stroke} /> : null}
      {name === 'film' ? (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2" {...stroke} />
          <path d="M8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4" {...stroke} />
        </>
      ) : null}
      {name === 'lock' ? (
        <>
          <rect x="5.5" y="10.5" width="13" height="9" rx="2" {...stroke} />
          <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" {...stroke} />
        </>
      ) : null}
      {name === 'ban' ? (
        <>
          <circle cx="12" cy="12" r="7.2" {...stroke} />
          <path d="M7.2 7.2 16.8 16.8" {...stroke} />
        </>
      ) : null}
      {name === 'chat' ? (
        <path d="M6 16.8 4.8 19.5 8.2 18A8 8 0 1 0 6 16.8Z" {...stroke} />
      ) : null}
      {name === 'heart' ? (
        <path d="M12 18.5s-6.2-3.7-6.2-8A3.4 3.4 0 0 1 12 8.2a3.4 3.4 0 0 1 6.2 2.3c0 4.3-6.2 8-6.2 8Z" {...stroke} />
      ) : null}
      {name === 'image' ? (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2" {...stroke} />
          <circle cx="9" cy="10" r="1.3" {...stroke} />
          <path d="m6.5 16 4-3.5 2.4 2 2-1.6L18 16" {...stroke} />
        </>
      ) : null}
      {name === 'shield' ? <path d="M12 3.8 19 6.4v5.3c0 4-2.8 6.6-7 8.5-4.2-1.9-7-4.5-7-8.5V6.4L12 3.8Z" {...stroke} /> : null}
      {name === 'doc' ? (
        <>
          <path d="M8 3.8h6.2L19 8.6V20a1.2 1.2 0 0 1-1.2 1.2H8A1.2 1.2 0 0 1 6.8 20V5A1.2 1.2 0 0 1 8 3.8Z" {...stroke} />
          <path d="M14 3.8V8.6H19M9 12.5h6M9 16h6" {...stroke} />
        </>
      ) : null}
      {name === 'info' ? (
        <>
          <circle cx="12" cy="12" r="7.2" {...stroke} />
          <path d="M12 11v5M12 8h.01" {...stroke} />
        </>
      ) : null}
    </svg>
  );
}

export function SettingsBackIcon() {
  return (
    <svg className="settings-back-icon" viewBox="0 0 24 24" aria-hidden focusable="false">
      <path
        d="M15 6.25 9.25 12 15 17.75"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SettingsSearchIcon() {
  return (
    <svg className="settings-search-icon" viewBox="0 0 24 24" aria-hidden>
      <circle cx="11" cy="11" r="6" {...stroke} />
      <path d="m16 16 4 4" {...stroke} />
    </svg>
  );
}

export type { IconName };
