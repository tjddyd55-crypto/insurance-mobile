import { createContext } from 'react';
import type { TextStyle } from 'react-native';

export const FontReady = createContext(false);

export function faceFor(weight: TextStyle['fontWeight']): TextStyle {
  const n = weight === 'bold' ? 700 : Number(weight);
  const family = n >= 700 ? 'Bold' : n >= 600 ? 'SemiBold' : n >= 500 ? 'Medium' : 'Regular';
  // Each Expo alias names one static face. Avoid synthetic platform weights.
  return { fontFamily: 'Pretendard-' + family, fontWeight: 'normal' };
}
