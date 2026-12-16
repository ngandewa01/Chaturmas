import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { IconButton } from './Buttons';
import { useAppTheme } from '@/theme/ThemeProvider';

/** Page wrapper: theme background, safe areas, and consistent horizontal padding. */
export function ScreenContainer({ children, edges = ['top', 'left', 'right'], style }: { children: React.ReactNode; edges?: ('top' | 'bottom' | 'left' | 'right')[]; style?: ViewStyle }) {
  const { colors } = useAppTheme();
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1, backgroundColor: colors.background }, style]}>
      {children}
    </SafeAreaView>
  );
}

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: React.ReactNode;
}

/** Top bar: optional back button (the system back gesture does the same thing), title, and trailing actions. */
export function AppHeader({ title, subtitle, onBack, backLabel = 'मागे जा', right }: AppHeaderProps) {
  const { colors, space } = useAppTheme();
  return (
    <View style={[styles.header, { paddingHorizontal: space.md, paddingVertical: space.xs, borderBottomColor: colors.border }]}>
      <View style={styles.side}>
        {onBack ? <IconButton icon="chevron-back" label={backLabel} onPress={onBack} testID="header-back" /> : null}
      </View>
      <View style={styles.center} accessibilityRole="header">
        <AppText variant="heading" align="center" numberOfLines={1}>{title}</AppText>
        {subtitle ? <AppText variant="caption" color="textSecondary" align="center" numberOfLines={1}>{subtitle}</AppText> : null}
      </View>
      <View style={[styles.side, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

/** Heading that separates groups on a screen, with an optional text action. */
export function SectionHeader({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  const { space } = useAppTheme();
  return (
    <View style={[styles.sectionRow, { marginTop: space.lg, marginBottom: space.sm }]}>
      <AppText variant="heading" style={{ flex: 1 }} accessibilityRole="header">{title}</AppText>
      {actionLabel && onAction ? (
        <AppText variant="label" color="accentText" onPress={onAction} accessibilityRole="link" accessibilityLabel={`${title}: ${actionLabel}`}>
          {actionLabel}
        </AppText>
      ) : null}
    </View>
  );
}

/** Quiet empty state with an icon, a title and a short message. */
export function EmptyState({ title, message, icon = 'leaf-outline' }: { title: string; message?: string; icon?: React.ComponentProps<typeof Ionicons>['name'] }) {
  const { colors, space, iconSize } = useAppTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: space.huge, paddingHorizontal: space.lg }} accessibilityLabel={`${title}. ${message ?? ''}`} accessible>
      <Ionicons name={icon} size={iconSize.xl} color={colors.accentDark} accessibilityElementsHidden />
      <AppText variant="heading" align="center" style={{ marginTop: space.md }}>{title}</AppText>
      {message ? <AppText variant="body" color="textSecondary" align="center" style={{ marginTop: space.xs }}>{message}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth },
  side: { width: 56, flexDirection: 'row', alignItems: 'center' },
  center: { flex: 1, alignItems: 'center' },
  sectionRow: { flexDirection: 'row', alignItems: 'center' },
});
