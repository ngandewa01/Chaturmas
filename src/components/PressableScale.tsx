import React, { useState } from 'react';
import { Animated, AccessibilityProps, GestureResponderEvent, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';

interface PressableScaleProps extends Omit<PressableProps, 'style'>, AccessibilityProps {
  style?: StyleProp<ViewStyle>;
  /** Scale on press-in. Reduced motion keeps opacity feedback only. */
  scale?: boolean;
  children: React.ReactNode;
}

/**
 * Press feedback shared by buttons and cards: scale to 0.97 over 120 ms on press-in,
 * return on release. Motion is replaced by a light opacity change when reduce-motion is on.
 */
export function PressableScale({ style, scale = true, onPressIn, onPressOut, children, ...rest }: PressableScaleProps) {
  const { motion } = useAppTheme();
  const reduced = useReducedMotion();
  const value = useState(() => new Animated.Value(1))[0];

  const animateTo = (to: number) => {
    Animated.timing(value, {
      toValue: to,
      duration: motion.durationFast,
      easing: motion.easing,
      useNativeDriver: true,
    }).start();
  };

  const handleIn = (e: GestureResponderEvent) => {
    if (scale && !reduced) animateTo(motion.pressScale);
    onPressIn?.(e);
  };
  const handleOut = (e: GestureResponderEvent) => {
    if (scale && !reduced) animateTo(1);
    onPressOut?.(e);
  };

  return (
    <Pressable
      {...rest}
      onPressIn={handleIn}
      onPressOut={handleOut}
      style={({ pressed }) => [style, pressed && reduced ? { opacity: 0.7 } : null]}
    >
      <Animated.View style={{ transform: [{ scale: value }] }}>{children}</Animated.View>
    </Pressable>
  );
}
