import { useContext } from 'react';
import { FontReady, faceFor } from '../fontFaces';
import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { useAppTheme } from '../DesignSystemProvider';
import type { SemanticColors } from '../themes';

export type AppTextVariant =
  | 'display'
  | 'title'
  | 'screenTitle'
  | 'navigationTitle'
  | 'heading'
  | 'subheading'
  | 'sectionTitle'
  | 'cardTitle'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'caption'
  | 'helper'
  | 'badge'
  | 'numeric'
  | 'button';

export type AppTextProps = TextProps & {
  variant?: AppTextVariant;
  color?: keyof SemanticColors;
  align?: TextStyle['textAlign'];
};

export function AppText({
  variant = 'body',
  color,
  align,
  style,
  ...rest
}: AppTextProps) {
  const theme = useAppTheme();
  const ready = useContext(FontReady);
  const override = StyleSheet.flatten(style);
  const weight = override?.fontWeight ?? theme.typography[variant].fontWeight;
  return (
    <Text
      style={[
        theme.typography[variant],
        color ? { color: theme.colors[color] } : null,
        align ? { textAlign: align } : null,
        style,
        ready && !override?.fontFamily ? faceFor(weight) : null,
      ]}
      {...rest}
    />
  );
}
