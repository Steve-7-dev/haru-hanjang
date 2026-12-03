import { FontFamily } from '@/constants/fonts';

/** Instagram-homage visual tokens for One Day One Shot — soft pastel accents */
export const Colors = {
  background: '#FFFFFF',
  backgroundMuted: '#F6F3F5',
  text: '#3A3A3A',
  textSecondary: '#8E8E8E',
  textInverse: '#FFFFFF',
  border: '#E4DEE2',
  borderLight: '#F0ECEF',
  heart: '#D97A86',
  link: '#5B7FA6',
  primary: '#7FA9D4',
  primaryDisabled: '#C5D7EA',
  overlay: 'rgba(0,0,0,0.35)',
  tabInactive: '#3A3A3A',
  tabActive: '#3A3A3A',
  inputBg: '#FAF8F9',
  danger: '#D97A86',
  success: '#8FCB9B',
  kakao: '#F3E7B8',
  kakaoText: '#3A3A3A',
  apple: '#3A3A3A',
  googleBorder: '#E4DEE2',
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
    fontFamily: FontFamily.sans,
    fontSize: 28,
    fontWeight: '700' as const,
    letterSpacing: -0.5,
  },
  username: {
    fontFamily: FontFamily.sans,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  body: {
    fontFamily: FontFamily.sans,
    fontSize: 14,
    fontWeight: '400' as const,
    lineHeight: 18,
  },
  caption: {
    fontFamily: FontFamily.sans,
    fontSize: 12,
    fontWeight: '400' as const,
    color: Colors.textSecondary,
  },
  button: {
    fontFamily: FontFamily.sans,
    fontSize: 14,
    fontWeight: '600' as const,
  },
} as const;
