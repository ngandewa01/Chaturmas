import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { AppText } from '@/components/AppText';
import { ScreenContainer } from '@/components/Layout';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Splash: the gold frame draws in, the inner frame follows, then the title rises.
 * Hands over to the home tabs after about 2 s. Reduced motion shows the final frame at once.
 */
export default function SplashScreen() {
  const { colors, radius, space, motion } = useAppTheme();
  const reduced = useReducedMotion();
  const outer = useSharedValue(0);
  const inner = useSharedValue(0);
  const title = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      outer.value = 1;
      inner.value = 1;
      title.value = 1;
    } else {
      const ease = { duration: motion.durationSlow, easing: motion.easing };
      outer.value = withTiming(1, { duration: 520, easing: motion.easing });
      inner.value = withDelay(180, withTiming(1, ease));
      title.value = withDelay(360, withTiming(1, { duration: 480, easing: motion.easing }));
    }
    const timer = setTimeout(() => router.replace('/home'), 2000);
    return () => clearTimeout(timer);
  }, [inner, motion.durationSlow, motion.easing, outer, reduced, title]);

  const outerStyle = useAnimatedStyle(() => ({ opacity: outer.value, transform: [{ scale: 0.8 + outer.value * 0.2 }] }));
  const innerStyle = useAnimatedStyle(() => ({ opacity: inner.value, transform: [{ scale: 0.85 + inner.value * 0.15 }] }));
  const titleStyle = useAnimatedStyle(() => ({ opacity: title.value, transform: [{ translateY: (1 - title.value) * (reduced ? 0 : 10) }] }));

  return (
    <ScreenContainer edges={[]} style={{ backgroundColor: colors.primary }}>
      <View style={styles.center} accessible accessibilityLabel="संपूर्ण चातुर्मास">
        <Animated.View style={[styles.mark, { borderColor: colors.accent, borderRadius: radius.lg }, outerStyle]}>
          <Animated.View style={[styles.markInner, { borderColor: colors.accent, borderRadius: radius.md }, innerStyle]} />
        </Animated.View>
        <Animated.View style={titleStyle}>
          <AppText variant="display" color="textOnPrimary" align="center" style={{ marginTop: space.lg }}>
            संपूर्ण चातुर्मास
          </AppText>
          <AppText variant="body" color="textOnPrimary" align="center" style={{ marginTop: space.xs, opacity: 0.85 }}>
            भक्तिभावाने वाचा
          </AppText>
        </Animated.View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  mark: { width: 120, height: 120, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  markInner: { width: 96, height: 96, borderWidth: 1 },
});
