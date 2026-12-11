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
 * System / SF Pro first, NanumSquareRound fallback (self-hosted).
 * Do not bundle SF Pro. On native, use NanumSquareRound after expo-font load.
 */
export const authFontFamily =
  Platform.OS === 'web'
    ? '-apple-system, "SF Pro Text", system-ui, NanumSquareRound, sans-serif'
    : 'NanumSquareRound';

export const authTextBase: TextStyle = {
  fontFamily: authFontFamily,
  color: AuthUi.ink,
};
