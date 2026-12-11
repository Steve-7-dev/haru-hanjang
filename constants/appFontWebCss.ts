/**
 * Web-only CSS for Expo static export: Nanum Square Round + Grand Hotel.
 * Do NOT force font-family on all #root spans/divs — that overrides Ionicons
 * and other icon fonts used by @expo/vector-icons.
 */
export const APP_FONT_WEB_CSS = `
@font-face {
  font-family: 'NanumSquareRound';
  font-weight: 400;
  font-style: normal;
  font-display: swap;
  src: url('/fonts/NanumSquareRoundR.woff2') format('woff2');
}
@font-face {
  font-family: 'NanumSquareRound';
  font-weight: 500;
  font-style: normal;
  font-display: swap;
  src: url('/fonts/NanumSquareRoundR.woff2') format('woff2');
}
@font-face {
  font-family: 'NanumSquareRound';
  font-weight: 600;
  font-style: normal;
  font-display: swap;
  src: url('/fonts/NanumSquareRoundB.woff2') format('woff2');
}
@font-face {
  font-family: 'NanumSquareRound';
  font-weight: 700;
  font-style: normal;
  font-display: swap;
  src: url('/fonts/NanumSquareRoundB.woff2') format('woff2');
}
@font-face {
  font-family: 'NanumSquareRound';
  font-weight: 800;
  font-style: normal;
  font-display: swap;
  src: url('/fonts/NanumSquareRoundEB.woff2') format('woff2');
}
@font-face {
  font-family: 'GrandHotel';
  font-weight: 400;
  font-style: normal;
  font-display: swap;
  src: url('/fonts/GrandHotel-Regular.woff2') format('woff2');
}

/* System first; NanumSquareRound self-hosted fallback (Hangul). Never force all spans (Ionicons). */
html, body, #root {
  font-family: -apple-system, 'SF Pro Text', system-ui, NanumSquareRound, sans-serif;
  letter-spacing: -0.01em;
}

#root input, #root textarea, #root button, #root select {
  font-family: -apple-system, 'SF Pro Text', system-ui, NanumSquareRound, sans-serif !important;
  letter-spacing: -0.01em;
}

#root input::placeholder,
#root textarea::placeholder,
#root input::-webkit-input-placeholder,
#root textarea::-webkit-input-placeholder {
  font-family: -apple-system, 'SF Pro Text', system-ui, NanumSquareRound, sans-serif !important;
}

.brand-wordmark,
#root .brand-wordmark {
  font-family: GrandHotel, cursive !important;
  font-weight: 400 !important;
  letter-spacing: 0.03em !important;
}

/* Keep vector-icon glyph fonts intact when present */
#root [class*="css-"][style*="ionicons"],
#root [style*="Ionicons"],
#root [style*="ionicons"] {
  font-family: ionicons, Ionicons !important;
}
`;

/** @deprecated Use APP_FONT_WEB_CSS */
export const PRETENDARD_WEB_CSS = APP_FONT_WEB_CSS;
