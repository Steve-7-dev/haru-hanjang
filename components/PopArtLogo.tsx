import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { FontFamily } from '@/constants/fonts';
import { PopArt } from '@/constants/popArt';

type Props = { size?: 'md' | 'lg' };

/** Elegant script wordmark — Grand Hotel. */
export function PopArtLogo({ size = 'lg' }: Props) {
  const fontSize = size === 'lg' ? 34 : 26;
  const lineHeight = fontSize * 1.15;

  return (
    <View style={styles.wrap} accessibilityRole="header">
      <AppText style={[styles.ink, { fontSize, lineHeight }]}>One Day One Shot</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'stretch',
    marginBottom: 4,
  },
  ink: {
    fontFamily: FontFamily.script,
    fontWeight: '400',
    color: PopArt.ink,
    letterSpacing: 0.6,
    textAlign: 'center',
  },
});
