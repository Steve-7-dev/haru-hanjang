import { StyleSheet, Text, View } from 'react-native';

import { FontFamily } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

type Props = { size?: 'sm' | 'md' | 'lg' };

export function Logo({ size = 'md' }: Props) {
  const fontSize = size === 'lg' ? 34 : size === 'sm' ? 22 : 28;
  return (
    <View>
      <Text style={[styles.logo, { fontSize, lineHeight: fontSize * 1.15 }]}>One Day One Shot</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  logo: {
    fontFamily: FontFamily.script,
    fontWeight: '400',
    color: Colors.text,
    letterSpacing: 0.6,
    textAlign: 'center',
  },
});
