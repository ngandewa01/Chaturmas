import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';
import { Reveal } from './Motion';
import { useAppTheme } from '@/theme/ThemeProvider';

export interface ShelfBook {
  id: string;
  title: string;
  /** Short label printed on the spine. */
  spineLabel: string;
  progress: number; // 0..1
  spine: 'royal' | 'green' | 'gold';
  onOpen: () => void;
}

const SPINE_HEIGHT = 156;

/** A wooden-toned shelf: book spines stand on a plank. Empty slots show where future volumes will go. */
export function Bookshelf({ books, emptySlots = 2 }: { books: ShelfBook[]; emptySlots?: number }) {
  const { colors, space, radius } = useAppTheme();
  const slots = [...books.map((b) => ({ kind: 'book' as const, book: b })), ...Array.from({ length: emptySlots }, () => ({ kind: 'empty' as const }))];

  return (
    <View accessibilityRole="list" accessibilityLabel="पुस्तकांचे कपाट" style={{ marginTop: space.md }}>
      <View style={[styles.shelfBody, { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, borderColor: colors.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.md, paddingTop: space.md, alignItems: 'flex-end', gap: space.md }}>
          {slots.map((slot, i) =>
            slot.kind === 'book' ? (
              <Reveal key={slot.book.id} index={i}>
                <SpineBook book={slot.book} />
              </Reveal>
            ) : (
              <Reveal key={`empty-${i}`} index={i}>
                <View accessible accessibilityLabel="रिकामी जागा" style={[styles.emptySpine, { borderColor: colors.border, borderRadius: radius.sm, height: SPINE_HEIGHT }]}>
                  <AppText variant="caption" color="textSecondary" align="center">लवकरच</AppText>
                </View>
              </Reveal>
            ),
          )}
        </ScrollView>
        <View style={[styles.plank, { backgroundColor: colors.accentDark }]} />
        <View style={[styles.plankFront, { backgroundColor: colors.border }]} />
      </View>
    </View>
  );
}

function SpineBook({ book }: { book: ShelfBook }) {
  const { colors, radius } = useAppTheme();
  const palette = { royal: colors.primary, green: colors.templeGreen, gold: colors.accentDark }[book.spine];
  const pct = Math.round(book.progress * 100);

  return (
    <PressableScale
      haptics="light"
      onPress={book.onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${book.title}, ${pct}% वाचून झाले`}
      style={{ width: 52 }}
    >
      <Animated.View style={[styles.spine, { backgroundColor: palette, borderRadius: radius.sm, height: SPINE_HEIGHT }]}>
        <View style={[styles.band, { borderColor: colors.accent, top: 10 }]} />
        <View style={styles.verticalWrap}>
          <AppText variant="label" color="textOnPrimary" numberOfLines={1} style={styles.verticalText}>{book.spineLabel}</AppText>
        </View>
        <View style={[styles.band, { borderColor: colors.accent, bottom: 10 }]} />
        <View style={[styles.spineProgress, { width: `${Math.max(4, pct)}%`, backgroundColor: colors.accent }]} />
      </Animated.View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  shelfBody: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  plank: { height: 10, marginHorizontal: -1 },
  plankFront: { height: 4 },
  spine: { width: 52, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', justifyContent: 'center' },
  band: { position: 'absolute', left: 6, right: 6, borderTopWidth: 1, borderBottomWidth: 1, height: 6 },
  verticalWrap: { width: 52, height: SPINE_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  verticalText: { width: SPINE_HEIGHT - 40, textAlign: 'center', transform: [{ rotate: '-90deg' }] },
  spineProgress: { position: 'absolute', bottom: 0, left: 0, height: 3 },
  emptySpine: { width: 52, borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
});
