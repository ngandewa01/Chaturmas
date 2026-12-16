import React, { useEffect, useRef } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Reveal: fade and rise 8 px, staggered 40 ms apart, at most six steps.
 * Reduced motion keeps the opacity change only.
 */
export function Reveal({ index = 0, children, style }: { index?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { motion } = useAppTheme();
  const reduced = useReducedMotion();
  const p = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      p.value = 1;
      return;
    }
    p.value = withDelay(Math.min(index, 6) * 40, withTiming(1, { duration: motion.durationSlow, easing: motion.easing }));
  }, [index, reduced, motion.durationSlow, motion.easing, p]);

  const animated = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * (reduced ? 0 : 8) }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Cross-fade when the content key changes (reader mode switch). Opacity only. */
export function CrossFade({ keyValue, children }: { keyValue: string; children: React.ReactNode }) {
  const { motion } = useAppTheme();
  const opacity = useSharedValue(1);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    opacity.value = 0;
    opacity.value = withTiming(1, { duration: motion.durationBase, easing: motion.easing });
  }, [keyValue, motion.durationBase, motion.easing, opacity]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ flex: 1 }, animated]}>{children}</Animated.View>;
}

/**
 * Icon "settle" when a state becomes active: the icon dips 2 px and eases back.
 * icon-motion: one short gesture, no bounce.
 */
export function SettleIcon({ active, children }: { active: boolean; children: React.ReactNode }) {
  const { motion } = useAppTheme();
  const reduced = useReducedMotion();
  const y = useSharedValue(0);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!active || reduced) return;
    y.value = withSequence(withTiming(2, { duration: 80 }), withTiming(0, { duration: motion.durationBase, easing: motion.easing }));
  }, [active, reduced, motion.durationBase, motion.easing, y]);

  const animated = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={animated}>{children}</Animated.View>;
}
