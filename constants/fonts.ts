import type { FontSource } from 'expo-font';

/**
 * Self-hosted faces:
 * - Nanum Square Round (SIL OFL 1.1) — app UI / Hangul. See licenses/OFL-NanumSquareRound.txt
 * - Grand Hotel (SIL OFL 1.1) — English brand script. See licenses/OFL-GrandHotel.txt
 */
export const FontFamily = {
  sans: 'NanumSquareRound',
  script: 'GrandHotel',
} as const;

export const appFontFaces: {
  fontFamily: string;
  fontDefinitions: { path: FontSource; weight: number }[];
}[] = [
  {
    fontFamily: FontFamily.sans,
    fontDefinitions: [
      { path: require('../assets/fonts/NanumSquareRoundR.ttf'), weight: 400 },
      { path: require('../assets/fonts/NanumSquareRoundR.ttf'), weight: 500 },
      { path: require('../assets/fonts/NanumSquareRoundB.ttf'), weight: 600 },
      { path: require('../assets/fonts/NanumSquareRoundB.ttf'), weight: 700 },
      { path: require('../assets/fonts/NanumSquareRoundEB.ttf'), weight: 800 },
    ],
  },
  {
    fontFamily: FontFamily.script,
    fontDefinitions: [{ path: require('../assets/fonts/GrandHotel-Regular.ttf'), weight: 400 }],
  },
];
