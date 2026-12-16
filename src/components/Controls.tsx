import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, TextInput, View } from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';
import { IconButton } from './Buttons';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ThemePreference } from '@/theme/ThemeProvider';

/** Progress bar in antique gold on a paper track. Announces its value to screen readers. */
export function ReadingProgress({ value, label, compact = false }: { value: number; label: string; compact?: boolean }) {
  const { colors, radius, space } = useAppTheme();
  const clamped = Math.min(1, Math.max(0, value));
  const pct = Math.round(clamped * 100);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: pct, text: `${pct}%` }}
    >
      <View style={{ height: compact ? 6 : 8, backgroundColor: colors.surfaceMuted, borderRadius: radius.pill, overflow: 'hidden' }}>
        <View style={{ width: `${pct}%`, height: '100%', backgroundColor: colors.accent, borderRadius: radius.pill }} />
      </View>
      {!compact ? (
        <AppText variant="caption" color="textSecondary" style={{ marginTop: space.xs }}>{`${pct}%`}</AppText>
      ) : null}
    </View>
  );
}

/** Search field with an accessible label, a clear button, and no motion beyond focus colour. */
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
      {value.length > 0 ? (
        <IconButton icon="close-circle" label="शोध पुसा" onPress={() => onChangeText('')} />
      ) : null}
    </View>
  );
}

/** Toggle for bookmarking a page or section. Exposes its state as a toggle button. */
export function BookmarkButton({ active, onToggle, label = 'खूण' }: { active: boolean; onToggle: () => void; label?: string }) {
  const { colors } = useAppTheme();
  return (
    <PressableScale
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={active ? `${label} काढा` : `${label} जोडा`}
      accessibilityState={{ checked: active }}
      hitSlop={4}
      style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name={active ? 'bookmark' : 'bookmark-outline'} size={24} color={active ? colors.accentDark : colors.primary} accessibilityElementsHidden />
    </PressableScale>
  );
}

/** Loading placeholder: soft pulse for skeleton blocks; static when reduce-motion is on. */
export function LoadingState({ label = 'लोड होत आहे' }: { label?: string }) {
  const { colors, radius, space } = useAppTheme();
  const reduced = useReducedMotion();
  const pulse = useState(() => new Animated.Value(0.5))[0];

  useEffect(() => {
    if (reduced) {
      pulse.setValue(0.6);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, pulse]);

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ padding: space.lg, gap: space.sm }}>
      <Animated.View style={{ opacity: pulse, height: 20, width: '60%', backgroundColor: colors.surfaceMuted, borderRadius: radius.sm }} />
      <Animated.View style={{ opacity: pulse, height: 14, width: '90%', backgroundColor: colors.surfaceMuted, borderRadius: radius.sm }} />
      <Animated.View style={{ opacity: pulse, height: 14, width: '75%', backgroundColor: colors.surfaceMuted, borderRadius: radius.sm }} />
      <AppText variant="caption" color="textSecondary" align="center">{label}</AppText>
    </View>
  );
}

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'सिस्टम' },
  { value: 'light', label: 'उजळ' },
  { value: 'dark', label: 'गडद' },
];

/** Segmented theme choice: System, Light, Dark. Behaves as a radio group. */
export function ThemeSelector({ value, onChange }: { value: ThemePreference; onChange: (next: ThemePreference) => void }) {
  const { colors, radius, space, touchTarget } = useAppTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="थीम निवडा" style={{ flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 4 }}>
      {OPTIONS.map((opt) => {
        const selected = opt.value === value;
        return (
          <PressableScale
            key={opt.value}
            testID={`theme-${opt.value}`}
            onPress={() => onChange(opt.value)}
            accessibilityRole="radio"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected, checked: selected }}
            style={{ flex: 1, minHeight: touchTarget - 8, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.surface : 'transparent', marginHorizontal: space.xxs }}
          >
            <AppText variant="label" color={selected ? 'text' : 'textSecondary'}>{opt.label}</AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
});
