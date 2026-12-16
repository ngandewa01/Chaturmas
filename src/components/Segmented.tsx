import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  testID?: string;
}

/**
 * Segmented control with a sliding thumb. The thumb glides between segments with an
 * ease-out curve; reduced motion jumps it. Behaves as a radio group (or tab list when role="tab").
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  role = 'radio',
  haptics = 'selection',
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  label: string;
  role?: 'radio' | 'tab';
  haptics?: 'selection' | 'none';
}) {
  const { colors, radius, space, touchTarget, motion, inset, elevation } = useAppTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const inner = Math.max(0, width - 8);
  const segment = options.length > 0 ? inner / options.length : 0;
  const thumbX = useSharedValue(0);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const target = index * segment;
  // Slide to the active segment whenever the value or the measured width changes.
  useEffect(() => {
    thumbX.value = reduced ? target : withTiming(target, { duration: motion.durationBase, easing: motion.easing });
  }, [target, reduced, motion.durationBase, motion.easing, thumbX]);

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: thumbX.value }] }));

  return (
    <View
      accessibilityRole={role === 'tab' ? 'tablist' : 'radiogroup'}
      accessibilityLabel={label}
      onLayout={onLayout}
      style={{ flexDirection: 'row', backgroundColor: colors.surface, boxShadow: inset, borderRadius: radius.md, padding: 4, overflow: 'hidden' }}
    >
      {width > 0 && segment > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: 4,
              bottom: 4,
              left: 4,
              width: segment,
              borderRadius: radius.sm,
              backgroundColor: role === 'tab' ? colors.primary : colors.surface,
              boxShadow: elevation[1].boxShadow,
            },
            thumb,
          ]}
        />
      ) : null}
      {options.map((opt) => {
        const selected = opt.value === value;
        const tone = selected ? (role === 'tab' ? 'textOnPrimary' : 'text') : 'textSecondary';
        return (
          <PressableScale
            key={opt.value}
            testID={opt.testID}
            scale={false}
            haptics={haptics}
            onPress={() => onChange(opt.value)}
            accessibilityRole={role}
            accessibilityLabel={opt.label}
            accessibilityState={{ selected, checked: selected }}
            style={{ flex: 1, minHeight: touchTarget - 8, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', marginHorizontal: space.xxs / 2 }}
          >
            <AppText variant="label" color={tone}>{opt.label}</AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}
