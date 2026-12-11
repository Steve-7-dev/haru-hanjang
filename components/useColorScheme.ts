import { useColorScheme as useColorSchemeCore } from 'react-native';

/** Native defaults to dark studio; still honors an explicit light system preference. */
export const useColorScheme = () => {
  const coreScheme = useColorSchemeCore();
  if (coreScheme === 'light') return 'light';
  return 'dark';
};
