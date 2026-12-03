import { Platform, type TextStyle } from 'react-native';

/** Instagram-homage auth chrome tokens (original brand, not IG assets). Soft pastel accents. */
export const AuthUi = {
  bg: '#F6F3F5',
  panel: '#FFFFFF',
  ink: '#3A3A3A',
  muted: '#8E8E8E',
  border: '#E4DEE2',
  inputBg: '#FAF8F9',
  primary: '#7FA9D4',
  primaryDisabled: '#C5D7EA',
  danger: '#D97A86',
  radius: 6,
} as const;

/**
 * System / SF Pro first, Pretendard fallback (self-hosted).
 * Do not bundle SF Pro. On native, System ≈ SF on iOS.
 */
export const authFontFamily =
  Platform.OS === 'web'
    ? '-apple-system, "SF Pro Text", system-ui, Pretendard, sans-serif'
    : Platform.OS === 'ios'
      ? 'System'
      : 'sans-serif';

export const authTextBase: TextStyle = {
  fontFamily: authFontFamily,
  color: AuthUi.ink,
};
