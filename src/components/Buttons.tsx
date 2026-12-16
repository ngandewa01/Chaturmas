import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';
import { useAppTheme } from '@/theme/ThemeProvider';

interface ButtonProps {
  label: string;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  testID?: string;
}

/** Primary action: one per screen. Royal blue fill, ivory text, 48 px minimum height. */
export function PrimaryButton({ label, onPress, icon, disabled, loading, accessibilityHint, testID }: ButtonProps) {
  const { colors, radius, touchTarget, space, elevation } = useAppTheme();
  const isDisabled = disabled || loading;
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      style={[
        styles.base,
        {
          minHeight: touchTarget,
          borderRadius: radius.md,
          paddingHorizontal: space.lg,
          backgroundColor: isDisabled ? colors.surfaceMuted : colors.primary,
          ...elevation[1],
        },
      ]}
    >
      <View style={styles.row}>
        {loading ? <ActivityIndicator color={colors.textOnPrimary} /> : null}
        {!loading && icon ? <Ionicons name={icon} size={20} color={colors.textOnPrimary} accessibilityElementsHidden /> : null}
        <AppText variant="heading" color={isDisabled ? 'textSecondary' : 'textOnPrimary'} style={{ marginLeft: icon || loading ? space.xs : 0 }}>
          {label}
        </AppText>
      </View>
    </PressableScale>
  );
}

/** Secondary action: outlined in antique gold on the surface, royal blue text. */
export function SecondaryButton({ label, onPress, icon, disabled, accessibilityHint, testID }: ButtonProps) {
  const { colors, radius, touchTarget, space } = useAppTheme();
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      style={[
        styles.base,
        {
          minHeight: touchTarget,
          borderRadius: radius.md,
          paddingHorizontal: space.lg,
          borderWidth: 1.5,
          borderColor: colors.accentText,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <View style={styles.row}>
        {icon ? <Ionicons name={icon} size={20} color={colors.ink} accessibilityElementsHidden /> : null}
        <AppText variant="heading" color="ink" style={{ marginLeft: icon ? space.xs : 0 }}>
          {label}
        </AppText>
      </View>
    </PressableScale>
  );
}

interface IconButtonProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string; // required: icon-only controls must have an accessible name
  onPress: () => void;
  active?: boolean;
  /** Nothing to do right now (e.g. no previous page): dimmed, not pressable, announced as unavailable. */
  disabled?: boolean;
  tone?: 'default' | 'onPrimary';
  testID?: string;
}

/** Icon-only control with a 48 px touch target and a required accessible label. */
export function IconButton({ icon, label, onPress, active, disabled, tone = 'default', testID }: IconButtonProps) {
  const { colors, touchTarget, iconSize } = useAppTheme();
  const iconColor = tone === 'onPrimary' ? colors.textOnPrimary : active ? colors.accentDark : colors.ink;
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      hitSlop={4}
      style={{ width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.38 : 1 }}
    >
      <Ionicons name={icon} size={iconSize.lg} color={iconColor} accessibilityElementsHidden />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
