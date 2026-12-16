import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';
import { Reveal } from './Motion';
import { useAppTheme } from '@/theme/ThemeProvider';

export interface ShelfBook {
  id: string;
  title: string;
  progress: number; // 0..1
  tone: 'royal' | 'green';
  onOpen: () => void;
}

/** Placeholder cover size (3:4). Generated in-app, never real book artwork. */
const COVER_W = 96;
const COVER_H = 128;

/**
 * One category shelf: a heading with a book count, then front-facing covers standing on a plank.
 * Empty slots show where future volumes will go. Scrolls horizontally when there are many books.
 */
export function Bookshelf({ title, books, emptySlots = 0 }: { title: string; books: ShelfBook[]; emptySlots?: number }) {
  const { colors, space, radius, elevation } = useAppTheme();
  const countLabel = books.length === 1 ? '1 पुस्तक' : `${books.length} पुस्तके`;
  const slots = [
    ...books.map((b) => ({ kind: 'book' as const, book: b })),
    ...Array.from({ length: emptySlots }, () => ({ kind: 'empty' as const })),
  ];

  return (
    <View style={{ marginBottom: space.lg }} accessibilityLabel={`${title}, ${countLabel}`}>
      <View style={styles.header}>
        <AppText variant="heading">{title}</AppText>
        <AppText variant="caption" color="textSecondary">{countLabel}</AppText>
      </View>
      <View style={{ marginTop: space.xs }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: space.md, paddingTop: space.md, alignItems: 'flex-end', gap: space.md }}
        >
          {slots.map((slot, i) =>
            slot.kind === 'book' ? (
              <Reveal key={slot.book.id} index={i}>
                <Cover book={slot.book} />
              </Reveal>
            ) : (
              <Reveal key={`empty-${i}`} index={i}>
                <EmptySlot />
              </Reveal>
            ),
          )}
        </ScrollView>
        <View
          style={[
            styles.plank,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border, borderRadius: radius.sm, marginHorizontal: space.xs },
            elevation[1],
          ]}
        />
      </View>
    </View>
  );
}

function Cover({ book }: { book: ShelfBook }) {
  const { colors, space, radius, elevation } = useAppTheme();
  const background = book.tone === 'green' ? colors.templeGreen : colors.primary;
  const pct = Math.round(book.progress * 100);

  return (
    <PressableScale
      haptics="light"
      onPress={book.onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${book.title}, ${pct}% वाचून झाले`}
    >
      <View style={[styles.cover, { width: COVER_W, height: COVER_H, backgroundColor: background, borderRadius: radius.sm, padding: space.md }, elevation[1]]}>
        <View style={[styles.coverFrame, { borderColor: colors.accent, borderRadius: radius.sm }]} />
        <AppText variant="label" color="textOnPrimary" align="center" numberOfLines={4}>{book.title}</AppText>
        <View style={[styles.coverProgress, { width: `${Math.max(4, pct)}%`, backgroundColor: colors.accent }]} />
      </View>
    </PressableScale>
  );
}

function EmptySlot() {
  const { colors, radius, space } = useAppTheme();
  return (
    <View
      accessible
      accessibilityLabel="रिकामी जागा"
      style={[styles.empty, { width: COVER_W, height: COVER_H, borderColor: colors.border, borderRadius: radius.sm, padding: space.xs }]}
    >
      <AppText variant="caption" color="textSecondary" align="center">लवकरच</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  plank: { height: 8, borderWidth: StyleSheet.hairlineWidth },
  cover: { justifyContent: 'center', overflow: 'hidden' },
  coverFrame: { position: 'absolute', top: 6, bottom: 6, left: 6, right: 6, borderWidth: 1 },
  coverProgress: { position: 'absolute', bottom: 0, left: 0, height: 4 },
  empty: { borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
});
