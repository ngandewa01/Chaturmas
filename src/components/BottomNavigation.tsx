import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';
import { useAppTheme } from '@/theme/ThemeProvider';
import { SettleIcon } from './Motion';

export interface NavItem {
  key: string;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconActive: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  selected: boolean;
}

/** Five-tab bottom bar. Selected tab uses a gold icon and a heavier label. Labels are always visible. */
export function BottomNavigation({ items }: { items: NavItem[] }) {
  const { colors, space, elevation, iconSize, typography } = useAppTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: space.xs, ...elevation[1] }]}
    >
      {items.map((item) => (
        <PressableScale
          key={item.key}
          testID={`tab-${item.key}`}
          onPress={item.onPress}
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
          <AppText variant="caption" color={item.selected ? 'text' : 'textSecondary'} style={{ fontSize: 12, lineHeight: 18, fontFamily: item.selected ? typography.label.fontFamily : typography.caption.fontFamily }}>
            {item.label}
          </AppText>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
});
