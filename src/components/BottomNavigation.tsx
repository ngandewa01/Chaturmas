import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';
import { SettleIcon } from './Motion';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface NavItem {
  key: string;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconActive: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  selected: boolean;
}

/**
 * Five-tab bar. A rounded pill slides under the selected tab; the icon settles,
 * the label turns to full text colour, and a selection haptic fires on change.
 */
export function BottomNavigation({ items }: { items: NavItem[] }) {
  const { colors, space, elevation, iconSize, typography, radius, motion } = useAppTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const count = Math.max(items.length, 1);
  const cell = width / count;
  const index = Math.max(0, items.findIndex((i) => i.selected));
  const pillX = useSharedValue(0);

  useEffect(() => {
    const target = index * cell;
    pillX.value = reduced ? target : withTiming(target, { duration: motion.durationBase, easing: motion.easing });
  }, [index, cell, reduced, motion.durationBase, motion.easing, pillX]);

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: pillX.value }] }));
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View
      accessibilityRole="tablist"
      onLayout={onLayout}
      style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: space.xs, ...elevation[1] }]}
    >
      {cell > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            { width: cell - 12, left: 6, top: 6, bottom: 6, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted },
            pill,
          ]}
        />
      ) : null}
      {items.map((item) => (
        <PressableScale
          key={item.key}
          testID={`tab-${item.key}`}
          onPress={item.onPress}
          haptics={item.selected ? 'none' : 'selection'}
          accessibilityRole="tab"
          accessibilityLabel={item.label}
          accessibilityState={{ selected: item.selected }}
          style={styles.tab}
        >
          <SettleIcon active={item.selected}>
            <Ionicons
              name={item.selected ? item.iconActive : item.icon}
              size={iconSize.lg}
              color={item.selected ? colors.accentDark : colors.textSecondary}
              accessibilityElementsHidden
            />
          </SettleIcon>
          <AppText
            variant="caption"
            color={item.selected ? 'text' : 'textSecondary'}
            style={{ fontSize: 12, lineHeight: 18, fontFamily: item.selected ? typography.label.fontFamily : typography.caption.fontFamily }}
          >
            {item.label}
          </AppText>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, overflow: 'hidden' },
  pill: { position: 'absolute' },
  tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
});
