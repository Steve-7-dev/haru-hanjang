import { Platform, type TextStyle } from 'react-native';

import { Colors } from '@/constants/theme';

/** Auth chrome tokens — dark studio by default. */
export const AuthUi = {
  bg: Colors.background,
  panel: Colors.surface,
  ink: Colors.text,
  muted: Colors.textSecondary,
  border: Colors.border,
  inputBg: Colors.inputBg,
  primary: Colors.primary,
  primaryDisabled: Colors.primaryDisabled,
  danger: Colors.danger,
  radius: 10,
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
