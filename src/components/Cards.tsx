import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';
import { ReadingProgress } from './Controls';
import { useAppTheme } from '@/theme/ThemeProvider';

/** General list or menu card. Elevation 1, 16 px padding, whole card is the touch target. */
export function ContentCard({
  title,
  subtitle,
  icon,
  onPress,
  testID,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  testID?: string;
}) {
  const { colors, radius, space, elevation, iconSize } = useAppTheme();
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, ...elevation[1] }]}
    >
      <View style={styles.row}>
        {icon ? (
          <View style={[styles.iconBox, { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, marginRight: space.md }]}>
            <Ionicons name={icon} size={iconSize.lg} color={colors.primary} accessibilityElementsHidden />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <AppText variant="heading">{title}</AppText>
          {subtitle ? <AppText variant="caption" color="textSecondary">{subtitle}</AppText> : null}
        </View>
        <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textSecondary} accessibilityElementsHidden />
      </View>
    </PressableScale>
  );
}

/** Devotional highlight card: temple-green rule on the left, serif body text. */
export function DevotionalCard({ title, body, onPress }: { title: string; body: string; onPress?: () => void }) {
  const { colors, radius, space, elevation } = useAppTheme();
  const content = (
    <View style={[styles.devotional, { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, ...elevation[1] }]}>
      <View style={[styles.devotionalRule, { backgroundColor: colors.templeGreen }]} />
      <View style={{ flex: 1 }}>
        <AppText variant="label" color="templeGreen">{title}</AppText>
        <AppText variant="readerBody" style={{ marginTop: space.xs }}>{body}</AppText>
      </View>
    </View>
  );
  if (!onPress) return <View accessible accessibilityLabel={`${title}. ${body}`}>{content}</View>;
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${body}`}>
      {content}
    </PressableScale>
  );
}

/** Book tile for the library: a blue cover placeholder with a gold frame and optional progress. */
export function BookCard({ title, subtitle, progress, pages, onPress }: { title: string; subtitle: string; progress: number; pages: number; onPress: () => void }) {
  const { colors, radius, space, elevation } = useAppTheme();
  const pct = Math.round(progress * 100);
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}, ${pct}% वाचून झाले`}
      style={[styles.book, { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, ...elevation[2] }]}
    >
      <View style={[styles.cover, { backgroundColor: colors.primary, borderRadius: radius.sm, borderColor: colors.accent }]}>
        <View style={[styles.coverInner, { borderColor: colors.accent, borderRadius: radius.sm }]} />
      </View>
      <View style={{ flex: 1, marginLeft: space.md }}>
        <AppText variant="heading" numberOfLines={2}>{title}</AppText>
        <AppText variant="caption" color="textSecondary">{subtitle}{pages ? ` · ${pages} पाने` : ''}</AppText>
        <View style={{ marginTop: space.sm }}>
          <ReadingProgress value={progress} label="वाचन प्रगती" compact />
        </View>
      </View>
    </PressableScale>
  );
}

/** Large generated cover for the book (no real artwork): gold frame, spine shade, icon and serif title. */
export function BookCover({ title, width = 176 }: { title: string; width?: number }) {
  const { colors, space, radius, iconSize, drop } = useAppTheme();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${title} मुखपृष्ठ`}
      style={[styles.bigCover, { width, height: Math.round(width * 1.4), backgroundColor: colors.primary, borderRadius: space.xs, padding: space.lg, boxShadow: drop }]}
    >
      <View style={[styles.bigFrame, { borderColor: colors.accent, borderRadius: radius.sm }]} />
      <View style={[styles.bigFrameInner, { borderColor: colors.accent, borderRadius: radius.sm / 2 }]} />
      <View style={styles.bigSpine} />
      <Ionicons name="book-outline" size={iconSize.xl} color={colors.accent} accessibilityElementsHidden />
      <AppText variant="title" color="textOnPrimary" align="center" style={{ marginTop: space.sm }}>{title}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bigCover: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  bigFrame: { position: 'absolute', top: 10, bottom: 10, left: 14, right: 10, borderWidth: 1.5 },
  bigFrameInner: { position: 'absolute', top: 16, bottom: 16, left: 20, right: 16, borderWidth: 0.75, opacity: 0.7 },
  // A darker strip at the left edge reads as the book's spine hinge.
  bigSpine: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 8, backgroundColor: 'rgba(0, 0, 0, 0.2)' },
  card: {},
  row: { flexDirection: 'row', alignItems: 'center' },
  iconBox: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  devotional: { flexDirection: 'row', overflow: 'hidden' },
  devotionalRule: { width: 4, marginRight: 16, borderRadius: 2 },
  book: { flexDirection: 'row', alignItems: 'center' },
  cover: { width: 64, height: 88, borderWidth: 2, padding: 4 },
  coverInner: { flex: 1, borderWidth: 1 },
});
