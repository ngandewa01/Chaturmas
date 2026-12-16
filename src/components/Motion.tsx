import React, { useEffect, useRef, useState } from 'react';
import { Animated, ViewStyle, StyleProp } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Entrance: fade + rise 8 px, staggered by 40 ms, at most six items (unslop motion rule).
 * Reduced motion: opacity only, no movement.
 */
export function FadeRise({ index = 0, children, style }: { index?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { motion } = useAppTheme();
  const reduced = useReducedMotion();
  const progress = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    const delay = Math.min(index, 6) * 40;
    Animated.timing(progress, {
      toValue: 1,
      duration: motion.durationSlow,
      delay,
      easing: motion.easing,
      useNativeDriver: true,
    }).start();
  }, [index, motion.durationSlow, motion.easing, progress]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [reduced ? 0 : 8, 0] });
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** Cross-fade for content swaps (reader mode switch). Opacity only, so it is safe with reduced motion. */
export function CrossFade({ keyValue, children }: { keyValue: string; children: React.ReactNode }) {
  const { motion } = useAppTheme();
  const opacity = useState(() => new Animated.Value(1))[0];
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: motion.durationBase, easing: motion.easing, useNativeDriver: true }).start();
  }, [keyValue, motion.durationBase, motion.easing, opacity]);

  return <Animated.View style={{ flex: 1, opacity }}>{children}</Animated.View>;
}

/** Icon "settle" for the selected tab (icon-motion: the icon sinks 2 px and eases back, no bounce). */
export function SettleIcon({ active, children }: { active: boolean; children: React.ReactNode }) {
  const { motion } = useAppTheme();
  const reduced = useReducedMotion();
  const y = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    if (!active || reduced) return;
    y.setValue(2);
    Animated.timing(y, { toValue: 0, duration: motion.durationBase, easing: motion.easing, useNativeDriver: true }).start();
  }, [active, reduced, motion.durationBase, motion.easing, y]);

  return <Animated.View style={{ transform: [{ translateY: y }] }}>{children}</Animated.View>;
}
