import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AppText } from '@/components/AppText';
import { ScreenContainer } from '@/components/Layout';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Splash: brand mark on royal blue, then hands over to the home tabs. */
export default function SplashScreen() {
  const { colors, radius, space, motion } = useAppTheme();
  const reduced = useReducedMotion();
  const fade = useState(() => new Animated.Value(reduced ? 1 : 0))[0];

  useEffect(() => {
    if (!reduced) {
      Animated.timing(fade, { toValue: 1, duration: motion.durationSlow, easing: motion.easing, useNativeDriver: true }).start();
    }
    const timer = setTimeout(() => router.replace('/home'), 1600);
    return () => clearTimeout(timer);
  }, [fade, motion, reduced]);

  return (
    <ScreenContainer edges={[]} style={{ backgroundColor: colors.primary }}>
      <Animated.View style={[styles.center, { opacity: fade }]} accessible accessibilityLabel="संपूर्ण चातुर्मास">
        <View style={[styles.mark, { borderColor: colors.accent, borderRadius: radius.lg }]}>
          <View style={[styles.markInner, { borderColor: colors.accent, borderRadius: radius.md }]} />
        </View>
        <AppText variant="display" color="textOnPrimary" align="center" style={{ marginTop: space.lg }}>
          संपूर्ण चातुर्मास
        </AppText>
        <AppText variant="body" color="textOnPrimary" align="center" style={{ marginTop: space.xs, opacity: 0.85 }}>
          भक्तिभावाने वाचा
        </AppText>
      </Animated.View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  mark: { width: 120, height: 120, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  markInner: { width: 96, height: 96, borderWidth: 1 },
});
