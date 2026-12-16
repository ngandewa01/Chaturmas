import React, { useRef, useState } from 'react';
import { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';
import { Reveal } from './Motion';
import { useAppTheme } from '@/theme/ThemeProvider';

export interface ShelfBook {
  id: string;
  title: string;
  /** Cover colour, from coverColors in the theme tokens. */
  color: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  progress?: number; // 0..1, books only
  onOpen: () => void;
}

/** Generated cover size. Covers are drawn in-app, never real book artwork. */
const COVER_W = 104;
const COVER_H = 144;
const GAP = 16;
/** The acrylic plank covers the lower part of each cover, as books stand in a shelf lip. */
const PLANK_H = 48;
const PLANK_LIFT = 8; // cover bottoms sit this far above the plank's bottom edge

/**
 * One category shelf: heading, book count and scroll arrows, then front-facing covers
 * standing in a translucent coloured acrylic shelf. Empty slots mark future volumes.
 */
export function Bookshelf({
  title,
  books,
  emptySlots = 0,
  tone = 'orange',
  countLabel,
}: {
  title: string;
  books: ShelfBook[];
  emptySlots?: number;
  tone?: 'orange' | 'blue';
  /** Overrides the default book count, e.g. for a shelf of sections. */
  countLabel?: string;
}) {
  const { colors, space, radius, drop } = useAppTheme();
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const [x, setX] = useState(0);
  const [viewW, setViewW] = useState(0);
  const [contentW, setContentW] = useState(0);

  const count = countLabel ?? (books.length === 1 ? '1 पुस्तक' : `${books.length} पुस्तके`);
  const slots = [
    ...books.map((b) => ({ kind: 'book' as const, book: b })),
    ...Array.from({ length: emptySlots }, () => ({ kind: 'empty' as const })),
  ];
  const step = (COVER_W + GAP) * 2;
  const maxX = Math.max(0, contentW - viewW);
  const canPrev = x > 4;
  const canNext = x < maxX - 4;
  // Arrows only when at least half a cover is out of view.
  const showArrows = maxX > COVER_W / 2;

  const scrollTo = (target: number) => {
    const next = Math.min(maxX, Math.max(0, target));
    scrollRef.current?.scrollTo({ x: next, animated: true });
    setX(next);
  };
  // Updated when a scroll settles, not per frame.
  const onSettle = (e: NativeSyntheticEvent<NativeScrollEvent>) => setX(e.nativeEvent.contentOffset.x);
  const plankColor = tone === 'blue' ? colors.shelfBlue : colors.shelfOrange;

  return (
    <View style={{ marginBottom: space.xl }} accessibilityLabel={`${title}, ${count}`}>
      <View style={styles.header}>
        <AppText variant="heading" style={styles.title}>{title}</AppText>
        <AppText variant="caption" color="textSecondary">{count}</AppText>
        {showArrows ? (
          <>
            <Chevron icon="chevron-back" label="मागील पुस्तके" disabled={!canPrev} onPress={() => scrollTo(x - step)} />
            <Chevron icon="chevron-forward" label="पुढील पुस्तके" disabled={!canNext} onPress={() => scrollTo(x + step)} />
          </>
        ) : null}
      </View>

      <View>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={COVER_W + GAP}
          decelerationRate="fast"
          onLayout={(e: LayoutChangeEvent) => setViewW(e.nativeEvent.layout.width)}
          onContentSizeChange={(w) => setContentW(w)}
          onMomentumScrollEnd={onSettle}
          onScrollEndDrag={onSettle}
          // Bleed to the screen edge so cover shadows are clipped off-screen, not at the page margin.
          style={{ marginHorizontal: -space.md }}
          contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: PLANK_LIFT, gap: GAP }}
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

        {/* Acrylic plank: drawn over the covers' lower edge; touches pass through to the covers. */}
        <View
          style={[
            styles.plank,
            { left: space.xs, right: space.xs, backgroundColor: plankColor, borderRadius: radius.md },
            { boxShadow: drop },
          ]}
        >
          <View style={[styles.gloss, { backgroundColor: colors.shelfGloss, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md }]} />
          <View style={[styles.screw, { left: space.sm, backgroundColor: colors.shelfScrew }]} />
          <View style={[styles.screw, { right: space.sm, backgroundColor: colors.shelfScrew }]} />
        </View>
      </View>
    </View>
  );
}

function Chevron({ icon, label, disabled, onPress }: { icon: 'chevron-back' | 'chevron-forward'; label: string; disabled: boolean; onPress: () => void }) {
  const { colors, touchTarget, iconSize } = useAppTheme();
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      haptics="selection"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={{ width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}
    >
      <Ionicons name={icon} size={iconSize.sm} color={colors.textSecondary} accessibilityElementsHidden />
    </PressableScale>
  );
}

function Cover({ book }: { book: ShelfBook }) {
  const { colors, space, radius, drop, iconSize } = useAppTheme();
  const label = book.progress === undefined ? book.title : `${book.title}, ${Math.round(book.progress * 100)}% वाचून झाले`;

  return (
    <PressableScale haptics="light" onPress={book.onOpen} accessibilityRole="button" accessibilityLabel={label}>
      <View
        style={[
          styles.cover,
          { width: COVER_W, height: COVER_H, backgroundColor: book.color, borderRadius: space.xxs, paddingTop: space.md, paddingHorizontal: space.sm, gap: space.xs },
          { boxShadow: drop },
        ]}
      >
        <View style={[styles.coverFrame, { borderColor: colors.accent, borderRadius: radius.sm / 2 }]} />
        <View style={[styles.spineShade, { backgroundColor: 'rgba(0, 0, 0, 0.18)' }]} />
        {book.icon ? <Ionicons name={book.icon} size={iconSize.lg} color={colors.accent} accessibilityElementsHidden /> : null}
        <AppText variant="label" color="textOnPrimary" align="center" numberOfLines={3}>{book.title}</AppText>
      </View>
    </PressableScale>
  );
}

function EmptySlot() {
  const { colors, space } = useAppTheme();
  return (
    <View
      accessible
      accessibilityLabel="रिकामी जागा, लवकरच"
      style={[styles.empty, { width: COVER_W, height: COVER_H, borderColor: colors.border, borderRadius: space.xxs, paddingTop: space.lg }]}
    >
      <AppText variant="caption" color="textSecondary" align="center">लवकरच</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  title: { flex: 1 },
  plank: { position: 'absolute', bottom: 0, height: PLANK_H, pointerEvents: 'none', overflow: 'visible' },
  gloss: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  screw: { position: 'absolute', top: PLANK_H / 2 - 4, width: 8, height: 8, borderRadius: 4 },
  cover: { overflow: 'hidden', alignItems: 'center' },
  coverFrame: { position: 'absolute', top: 6, bottom: 6, left: 6, right: 6, borderWidth: 1 },
  // A darker strip at the left edge reads as the book's spine hinge.
  spineShade: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 6 },
  empty: { borderWidth: 1, borderStyle: 'dashed', alignItems: 'center' },
});
