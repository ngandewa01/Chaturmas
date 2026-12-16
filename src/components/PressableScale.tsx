import React from 'react';
import { AccessibilityProps, GestureResponderEvent, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { haptic, HapticKind } from '@/motion/haptics';

interface PressableScaleProps extends Omit<PressableProps, 'style'>, AccessibilityProps {
  style?: StyleProp<ViewStyle>;
  /** Scale on press-in. Reduced motion keeps an opacity change only. */
  scale?: boolean;
  /** Haptic on press. Default none. */
  haptics?: HapticKind;
  children: React.ReactNode;
}

/**
 * Press feedback: the content eases to 0.97 in 120 ms and back, with an optional haptic.
 */
export function PressableScale({ style, scale = true, haptics = 'none', onPress, onPressIn, onPressOut, children, ...rest }: PressableScaleProps) {
  const { motion } = useAppTheme();
  const reduced = useReducedMotion();
  const pressed = useSharedValue(0);

  const animated = useAnimatedStyle(() => {
    const k = scale && !reduced ? 1 - pressed.value * (1 - motion.pressScale) : 1;
    return { transform: [{ scale: k }], opacity: reduced && pressed.value ? 0.7 : 1 };
  });

  const ease = { duration: motion.durationFast, easing: motion.easing };

  return (
    <Pressable
      {...rest}
      onPressIn={(e: GestureResponderEvent) => {
        pressed.value = withTiming(1, ease);
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        pressed.value = withTiming(0, { duration: motion.durationBase, easing: motion.easing });
        onPressOut?.(e);
      }}
      onPress={(e: GestureResponderEvent) => {
        haptic(haptics);
        onPress?.(e);
      }}
      style={style}
    >
      <Animated.View style={animated}>{children}</Animated.View>
    </Pressable>
  );
}
