import React, { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing as REasing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  withSequence,
} from 'react-native-reanimated';
import { AppText } from './AppText';
import { IconButton } from './Buttons';
import { PressableScale } from './PressableScale';
import { SegmentedControl } from './Segmented';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ThemePreference } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Progress bar: the gold fill eases to its value; screen readers hear the percentage. */
export function ReadingProgress({ value, label, compact = false }: { value: number; label: string; compact?: boolean }) {
  const { colors, radius, space, motion } = useAppTheme();
  const reduced = useReducedMotion();
  const clamped = Math.min(1, Math.max(0, value));
  const pct = Math.round(clamped * 100);
  const fill = useSharedValue(0);

  useEffect(() => {
    fill.value = reduced ? clamped : withTiming(clamped, { duration: motion.durationSlow, easing: motion.easing });
  }, [clamped, reduced, motion.durationSlow, motion.easing, fill]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: pct, text: `${pct}%` }}>
      <View style={{ height: compact ? 6 : 8, backgroundColor: colors.surfaceMuted, borderRadius: radius.pill, overflow: 'hidden' }}>
        <Animated.View style={[{ height: '100%', backgroundColor: colors.accent, borderRadius: radius.pill }, fillStyle]} />
      </View>
      {!compact ? <AppText variant="caption" color="textSecondary" style={{ marginTop: space.xs }}>{`${pct}%`}</AppText> : null}
    </View>
  );
}

/** Search field with an accessible label and a clear action. */
export function SearchBar({ value, onChangeText, placeholder = 'शोधा', onSubmit }: { value: string; onChangeText: (v: string) => void; placeholder?: string; onSubmit?: () => void }) {
  const { colors, radius, space, touchTarget, iconSize, typography } = useAppTheme();
  return (
    <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: touchTarget }]}>
      <Ionicons name="search" size={iconSize.md} color={colors.textSecondary} accessibilityElementsHidden />
      <TextInput
        accessibilityLabel="शोध"
        accessibilityHint="पुस्तकातील शब्द शोधण्यासाठी लिहा"
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        returnKeyType="search"
        style={{ flex: 1, marginLeft: space.xs, color: colors.text, fontFamily: typography.body.fontFamily, fontSize: typography.body.fontSize, paddingVertical: space.xs }}
        maxFontSizeMultiplier={2}
      />
      {value.length > 0 ? <IconButton icon="close-circle" label="शोध पुसा" onPress={() => onChangeText('')} /> : null}
    </View>
  );
}

/**
 * Bookmark toggle. Saving drops the ribbon into place with a light haptic (icon-motion: "the ribbon drops into the page").
 */
export function BookmarkButton({ active, onToggle, label = 'खूण' }: { active: boolean; onToggle: () => void; label?: string }) {
  const { colors, motion } = useAppTheme();
  const reduced = useReducedMotion();
  const drop = useSharedValue(0);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!active || reduced) return;
    drop.value = withSequence(withTiming(-4, { duration: 80 }), withTiming(0, { duration: motion.durationBase, easing: motion.easing }));
  }, [active, reduced, motion.durationBase, motion.easing, drop]);

  const ribbon = useAnimatedStyle(() => ({ transform: [{ translateY: drop.value }] }));

  return (
    <PressableScale
      onPress={onToggle}
      haptics={active ? 'none' : 'success'}
      accessibilityRole="button"
      accessibilityLabel={active ? `${label} काढा` : `${label} जोडा`}
      accessibilityState={{ checked: active }}
      hitSlop={4}
      style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View style={ribbon}>
        <Ionicons name={active ? 'bookmark' : 'bookmark-outline'} size={24} color={active ? colors.accentDark : colors.primary} accessibilityElementsHidden />
      </Animated.View>
    </PressableScale>
  );
}

/**
 * Loading state: skeleton blocks with a soft highlight band that sweeps across.
 * Reduced motion shows the static blocks.
 */
export function LoadingState({ label = 'लोड होत आहे' }: { label?: string }) {
  const { colors, radius, space } = useAppTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const sweep = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    sweep.value = withRepeat(withTiming(1, { duration: 1400, easing: REasing.bezier(0.4, 0, 0.6, 1) }), -1, false);
  }, [reduced, sweep]);

  const band = useAnimatedStyle(() => ({ transform: [{ translateX: -width + sweep.value * width * 2 }] }));
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const block = (w: string, h: number, key: string) => (
    <View key={key} style={{ height: h, width: w, backgroundColor: colors.surfaceMuted, borderRadius: radius.sm, overflow: 'hidden' }}>
      {!reduced ? (
        <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '40%', backgroundColor: colors.surface, opacity: 0.6 }, band]} />
      ) : null}
    </View>
  );

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} onLayout={onLayout} style={{ padding: space.lg, gap: space.sm }}>
      {block('60%', 20, 'a')}
      {block('90%', 14, 'b')}
      {block('75%', 14, 'c')}
      <AppText variant="caption" color="textSecondary" align="center">{label}</AppText>
    </View>
  );
}

const OPTIONS: { value: ThemePreference; label: string; testID: string }[] = [
  { value: 'system', label: 'सिस्टम', testID: 'theme-system' },
  { value: 'light', label: 'उजळ', testID: 'theme-light' },
  { value: 'dark', label: 'गडद', testID: 'theme-dark' },
];

/** Theme choice on the sliding segmented control: System, Light, Dark. */
export function ThemeSelector({ value, onChange }: { value: ThemePreference; onChange: (next: ThemePreference) => void }) {
  return <SegmentedControl options={OPTIONS} value={value} onChange={onChange} label="थीम निवडा" role="radio" />;
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
});
