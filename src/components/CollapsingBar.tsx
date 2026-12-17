import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { SharedValue, useAnimatedReaction, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useAppTheme } from '@/theme/ThemeProvider';

export const SLIM_HEIGHT = 48;
/** Travel (px) in one direction before the slim bar hides or returns, so small wobbles do nothing. */
export const TRAVEL = 12;
const FULL_ESTIMATE = 128; // until the full header is measured

/** Distance scrolled in the current direction; a reversal starts again from the new movement. */
export function travelAfter(travel: number, delta: number) {
  'worklet';
  if (delta === 0) return travel;
  return travel !== 0 && Math.sign(travel) === Math.sign(delta) ? travel + delta : delta;
}

/**
 * Whether the slim bar should be showing. While the full header (height `top`) is leaving, and for
 * a little way after, it stays; deeper in, it follows the scroll direction: moving down hides it,
 * moving back up brings it back.
 */
export function slimWanted(y: number, travel: number, showing: boolean, top: number) {
  'worklet';
  if (y <= top + SLIM_HEIGHT * 2) return true;
  if (travel > TRAVEL) return false;
  if (travel < -TRAVEL) return true;
  return showing;
}

/** How far the slim bar is down, 0 (out of sight) to 1: it emerges as the full header's bottom edge leaves. */
export function slimReveal(y: number, top: number, slim: number) {
  'worklet';
  return Math.min(1, Math.max(0, (y - (top - SLIM_HEIGHT)) / SLIM_HEIGHT)) * slim;
}

/** The full header scrolls away with the page, one to one. */
export function fullShift(y: number, top: number) {
  'worklet';
  return 0 - Math.min(Math.max(y, 0), top);
}

export interface BarState {
  y: SharedValue<number>; // scroll offset
  slim: SharedValue<number>; // 1 the slim bar may show .. 0 it is tucked away
  height: SharedValue<number>; // height of the full header
}

export function useBarState(): BarState {
  return { y: useSharedValue(0), slim: useSharedValue(1), height: useSharedValue(FULL_ESTIMATE) };
}

/**
 * Header that gives the screen back to the reader. It sits over the page area. At the top it is the
 * full header; as you scroll down it scrolls away with the page and a slim bar slides in. Scrolling
 * further down tucks the slim bar away, and scrolling up brings it back. Everything moves with
 * transforms only, so the pages never resize or jump. Only the visible version is exposed to touch
 * and screen readers.
 */
export function CollapsingBar({
  bar,
  full,
  compact,
  onHeight,
}: {
  bar: BarState;
  full: React.ReactNode;
  compact: React.ReactNode;
  onHeight?: (height: number) => void;
}) {
  const { colors, drop } = useAppTheme();
  const { y, slim, height } = bar;
  const [mode, setMode] = useState<'full' | 'slim' | 'hidden'>('full');

  useAnimatedReaction(
    () => (y.get() < height.get() * 0.5 ? 'full' : slimReveal(y.get(), height.get(), slim.get()) > 0.5 ? 'slim' : 'hidden'),
    (now, before) => {
      if (now !== before) scheduleOnRN(setMode, now);
    },
  );

  const fullStyle = useAnimatedStyle(() => ({ transform: [{ translateY: fullShift(y.get(), height.get()) }] }));
  const slimStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -SLIM_HEIGHT * (1 - slimReveal(y.get(), height.get(), slim.get())) }] }));

  const visible = (shown: boolean) => ({
    accessibilityElementsHidden: !shown,
    importantForAccessibility: shown ? ('auto' as const) : ('no-hide-descendants' as const),
  });

  return (
    <View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="box-none">
      <Animated.View
        style={[styles.top, { backgroundColor: colors.background, boxShadow: drop }, fullStyle]}
        pointerEvents={mode === 'full' ? 'box-none' : 'none'}
        onLayout={(e) => {
          height.set(e.nativeEvent.layout.height);
          onHeight?.(e.nativeEvent.layout.height);
        }}
        {...visible(mode === 'full')}
      >
        {full}
      </Animated.View>
      <Animated.View
        style={[styles.top, { height: SLIM_HEIGHT, backgroundColor: colors.background, boxShadow: drop }, slimStyle]}
        pointerEvents={mode === 'slim' ? 'auto' : 'none'}
        {...visible(mode === 'slim')}
      >
        {compact}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
});
