import React from 'react';
import { StyleProp, Text, TextProps, TextStyle } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { TypeVariant } from '@/theme/tokens';

interface AppTextProps extends TextProps {
  variant?: TypeVariant;
  color?: 'text' | 'textSecondary' | 'primary' | 'accentText' | 'textOnPrimary' | 'error' | 'templeGreen';
  align?: TextStyle['textAlign'];
  style?: StyleProp<TextStyle>;
}

/**
 * The only text primitive in the app. Applies the type scale and colour tokens and
 * allows scaling up to 2x for accessibility (larger sizes are capped to keep layouts stable).
 */
export function AppText({ variant = 'body', color = 'text', align, style, children, ...rest }: AppTextProps) {
  const { colors, typography } = useAppTheme();
  const t = typography[variant];
  return (
    <Text
      allowFontScaling
      maxFontSizeMultiplier={2}
      {...rest}
      style={[{ fontFamily: t.fontFamily, fontSize: t.fontSize, lineHeight: t.lineHeight, color: colors[color === 'primary' ? 'primary' : color], textAlign: align }, style]}
    >
      {children}
    </Text>
  );
}
