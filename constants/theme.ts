import { FontFamily } from '@/constants/fonts';

/** Dark-studio visual tokens for One Day One Shot (light palette kept for toggle). */
export const Colors = {
  background: '#0B0B0D',
  backgroundMuted: '#141417',
  surface: '#1C1C21',
  text: '#F2F2F4',
  textSecondary: '#9A9AA3',
  textInverse: '#0B0B0D',
  border: '#2A2A30',
  borderLight: '#222228',
  hairline: 'rgba(255,255,255,0.08)',
  heart: '#E07A86',
  link: '#8EB4D8',
  primary: '#8EB4D8',
  primaryDisabled: '#3A4552',
  overlay: 'rgba(0,0,0,0.62)',
  tabInactive: '#9A9AA3',
  tabActive: '#F2F2F4',
  inputBg: '#141417',
  danger: '#E07A86',
  success: '#7CBF8E',
  kakao: '#FEE500',
  kakaoText: '#191919',
  apple: '#F2F2F4',
  googleBorder: '#2A2A30',
} as const;

export const LightColors = {
  background: '#F4F4F6',
  backgroundMuted: '#EDEDF1',
  surface: '#FFFFFF',
  text: '#1A1A1E',
  textSecondary: '#6E6E76',
  textInverse: '#FFFFFF',
  border: '#E2E2E8',
  borderLight: '#ECECF1',
  hairline: 'rgba(0,0,0,0.08)',
  heart: '#D97A86',
  link: '#4F7FA8',
  primary: '#4F7FA8',
  primaryDisabled: '#B7C9D9',
  overlay: 'rgba(0,0,0,0.35)',
  tabInactive: '#6E6E76',
  tabActive: '#1A1A1E',
  inputBg: '#F7F7F9',
  danger: '#D97A86',
  success: '#5FA873',
  kakao: '#FEE500',
  kakaoText: '#191919',
  apple: '#1A1A1E',
  googleBorder: '#E2E2E8',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Typography = {
  logo: {
    fontFamily: FontFamily.script,
    fontSize: 28,
    fontWeight: '400' as const,
    letterSpacing: 0.6,
  },
  username: {
    fontFamily: FontFamily.sans,
    fontSize: 14,
    fontWeight: '700' as const,
    letterSpacing: -0.01,
  },
  body: {
    fontFamily: FontFamily.sans,
    fontSize: 14,
    fontWeight: '400' as const,
    lineHeight: 20,
    letterSpacing: -0.01,
  },
  caption: {
    fontFamily: FontFamily.sans,
    fontSize: 12,
    fontWeight: '400' as const,
    letterSpacing: 0.01,
    color: Colors.textSecondary,
  },
  button: {
    fontFamily: FontFamily.sans,
    fontSize: 14,
    fontWeight: '700' as const,
    letterSpacing: 0.02,
  },
  number: {
    fontFamily: FontFamily.sans,
    fontSize: 13,
    fontWeight: '700' as const,
    letterSpacing: 0.04,
  },
} as const;
