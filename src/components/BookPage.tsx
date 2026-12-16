import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppText } from './AppText';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { haptic } from '@/motion/haptics';
import type { Paper } from '@/theme/tokens';

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
/** Page numbers in Devanagari digits, as printed in Marathi books. */
export const toDevanagari = (n: number) => String(n).replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)]);

const EDGE = 8; // room for the stacked page edges on the fore-edge and bottom
const TURN_MS = 460;
// The leaf moves across the screen, so it uses ease-in-out rather than the UI ease-out.
const turnEasing = Easing.bezier(0.77, 0, 0.175, 1);

/**
 * One printed page: paper leaf over a few stacked page edges, a shade towards the spine,
 * a running head with the book title and the page number at the foot.
 */
export function BookPage({ paper, runningHead, pageNumber, children }: { paper: Paper; runningHead: string; pageNumber: number; children: React.ReactNode }) {
  const { space, drop } = useAppTheme();
  return (
    <View style={styles.wrap}>
      {/* Stacked page edges, drawn back to front: each sits a little further out than the one above it. */}
      {[EDGE, (EDGE * 2) / 3, EDGE / 3].map((offset) => (
        <View
          key={offset}
          style={[styles.edge, { top: offset / 2, right: EDGE - offset, bottom: EDGE - offset, backgroundColor: paper.edge }]}
        />
      ))}
      <View
        style={[
          styles.leaf,
          {
            backgroundColor: paper.page,
            paddingTop: space.lg,
            paddingBottom: space.md,
            paddingLeft: space.xl,
            paddingRight: space.lg,
            // Drop shadow under the leaf, and an inset shade from the spine (left) edge.
            boxShadow: `${drop}, inset 22px 0 24px -16px ${paper.gutter}`,
          },
        ]}
      >
        <View style={[styles.spine, { backgroundColor: paper.gutter }]} />
        <AppText variant="caption" align="center" style={{ color: paper.muted }} numberOfLines={1}>{runningHead}</AppText>
        <View style={[styles.rule, { backgroundColor: paper.muted, marginTop: space.xxs, marginBottom: space.md }]} />
        <View style={{ flex: 1 }}>{children}</View>
        <AppText variant="caption" align="center" style={{ color: paper.muted, marginTop: space.xs }} accessibilityLabel={`पान ${pageNumber}`}>
          {`— ${toDevanagari(pageNumber)} —`}
        </AppText>
      </View>
    </View>
  );
}

/**
 * Page-turn state. Animations start from the event handlers (not effects), so rapid taps
 * retarget from the live angle. Forward: the current leaf swings away around the spine.
 * Back: the previous leaf swings in over the current one. Reduced motion swaps instantly.
 */
export function usePageTurn(count: number) {
  const reduced = useReducedMotion();
  const [page, setPage] = useState(0); // the page being read (updates at once)
  const [base, setBase] = useState(0); // the page drawn underneath the moving leaf
  const [leaf, setLeaf] = useState<number | null>(null);
  const angle = useSharedValue(0);
  const target = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const goTo = useCallback(
    (next: number) => {
      const from = target.current;
      const to = Math.max(0, Math.min(count - 1, next));
      if (to === from) return;
      target.current = to;
      if (timer.current) clearTimeout(timer.current);
      haptic('light');
      setPage(to);
      if (reduced) {
        setLeaf(null);
        setBase(to);
        return;
      }
      if (to > from) {
        setLeaf(from);
        setBase(to);
        angle.set(0);
        angle.set(withTiming(-90, { duration: TURN_MS, easing: turnEasing }));
        timer.current = setTimeout(() => setLeaf(null), TURN_MS);
      } else {
        setLeaf(to);
        angle.set(-90);
        angle.set(withTiming(0, { duration: TURN_MS, easing: turnEasing }));
        timer.current = setTimeout(() => {
          setBase(to);
          setLeaf(null);
        }, TURN_MS);
      }
    },
    [count, reduced, angle],
  );

  const next = useCallback(() => goTo(target.current + 1), [goTo]);
  const prev = useCallback(() => goTo(target.current - 1), [goTo]);

  const leafStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 2400 }, { rotateY: `${angle.value}deg` }],
  }));
  // The turning leaf darkens as it tilts away from the light.
  const shadeStyle = useAnimatedStyle(() => ({ opacity: interpolate(angle.value, [-90, 0], [0.35, 0]) }));

  return {
    page,
    base,
    leaf,
    leafStyle,
    shadeStyle,
    next,
    prev,
  };
}

/** Draws the resting page and, while turning, the moving leaf. Horizontal swipes turn pages. */
export function PageTurnView({
  turn,
  renderPage,
  swipeEnabled = true,
}: {
  turn: ReturnType<typeof usePageTurn>;
  renderPage: (index: number) => React.ReactNode;
  swipeEnabled?: boolean;
}) {
  const { next, prev } = turn;
  // Capture only clearly horizontal drags, so vertical scrolling inside a page still works.
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => swipeEnabled && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_, g) => {
          if (g.dx < -48) next();
          else if (g.dx > 48) prev();
        },
      }),
    [next, prev, swipeEnabled],
  );

  return (
    <View style={styles.turnArea} {...responder.panHandlers}>
      {renderPage(turn.base)}
      {turn.leaf !== null ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.turningLeaf, turn.leafStyle]}>
          {renderPage(turn.leaf)}
          <Animated.View style={[StyleSheet.absoluteFill, styles.turnShade, turn.shadeStyle]} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  edge: { position: 'absolute', left: 0, borderTopRightRadius: 3, borderBottomRightRadius: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(60, 40, 20, 0.12)' },
  leaf: { position: 'absolute', top: 0, left: 0, right: EDGE, bottom: EDGE, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  spine: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 1 },
  rule: { height: StyleSheet.hairlineWidth, opacity: 0.4, alignSelf: 'stretch' },
  turnArea: { flex: 1 },
  turningLeaf: { transformOrigin: 'left center' },
  turnShade: { backgroundColor: '#000', right: EDGE, bottom: EDGE, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
});
