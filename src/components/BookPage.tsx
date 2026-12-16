import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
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
const PENDING = 2;
// The leaf moves across the screen, so it uses ease-in-out rather than the UI ease-out.
const turnEasing = Easing.bezier(0.77, 0, 0.175, 1);

/**
 * One printed page: paper leaf over a few stacked page edges, a shade towards the spine,
 * a running head with the book title and the page number at the foot.
 * By default it fills its parent; with `minHeight` (scroll layout) it grows with its content.
 */
export function BookPage({
  paper,
  runningHead,
  pageNumber,
  minHeight,
  children,
}: {
  paper: Paper;
  runningHead: string;
  pageNumber: number;
  minHeight?: number;
  children: React.ReactNode;
}) {
  const { space, drop } = useAppTheme();
  const grows = minHeight !== undefined;
  return (
    <View style={grows ? { minHeight } : styles.wrap}>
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
          grows ? styles.grow : styles.wrap,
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
        <View style={grows ? styles.grow : styles.wrap}>{children}</View>
        <AppText variant="caption" align="center" style={{ color: paper.muted, marginTop: space.xs }} accessibilityLabel={`पान ${pageNumber}`}>
          {`— ${toDevanagari(pageNumber)} —`}
        </AppText>
      </View>
    </View>
  );
}

/** Fore-edge under the finger: the leaf's angle (degrees, 0 flat to -90 edge-on) whose edge sits at x = edgeX. */
export function edgeAngle(edgeX: number, width: number) {
  'worklet';
  const ratio = Math.min(1, Math.max(0, edgeX / Math.max(1, width)));
  return -(Math.acos(ratio) * 180) / Math.PI;
}

/**
 * Whether a released drag completes the turn: the fore-edge has crossed the middle of the page
 * (cos 60° = 0.5, so -60°), or the finger flicked in the turning direction.
 */
export function shouldCommit(dir: 1 | -1, angle: number, velocityX: number) {
  'worklet';
  const FLICK = 500; // px/s
  const HALFWAY = -60;
  if (dir === 1) return velocityX < -FLICK || (angle < HALFWAY && velocityX < FLICK);
  return velocityX > FLICK || (angle > HALFWAY && velocityX > -FLICK);
}

/**
 * Page-turn state and gesture. While a finger is down the leaf tracks it on the UI thread,
 * keeping the page's fore-edge under the finger. On release it settles with the finger's
 * velocity: forward if dragged past halfway or flicked, otherwise back. The arrows animate
 * the same turn. Reduced motion keeps dragging (direct manipulation) but taps swap instantly.
 */
export function usePageTurn(count: number, { swipeEnabled = true }: { swipeEnabled?: boolean } = {}) {
  const reduced = useReducedMotion();
  const [page, setPage] = useState(0); // the page being read
  const [base, setBase] = useState(0); // the page drawn underneath the moving leaf
  const [leaf, setLeaf] = useState<number | null>(null);
  const angle = useSharedValue(0);
  const dir = useSharedValue(0); // 1 forward, -1 back, PENDING direction not yet known, 0 no drag
  const width = useSharedValue(1);
  const busy = useSharedValue(false); // a settle animation is running
  const canFwd = useSharedValue(count > 1);
  const canBack = useSharedValue(false);
  const target = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const land = useCallback(
    (to: number) => {
      target.current = to;
      setPage(to);
      setBase(to);
      setLeaf(null);
      canFwd.set(to < count - 1);
      canBack.set(to > 0);
      busy.set(false);
    },
    [count, canFwd, canBack, busy],
  );

  // Arrow buttons and keyboard: an animated turn without a finger.
  const goTo = useCallback(
    (next: number) => {
      if (busy.get()) {
        if (!timer.current) return; // a drag is settling: let it finish
        // A tap during an arrow turn finishes that turn at once, then starts the next.
        clearTimeout(timer.current);
        timer.current = null;
        land(target.current);
      }
      const from = target.current;
      const to = Math.max(0, Math.min(count - 1, next));
      if (to === from) return;
      haptic('light');
      if (reduced) {
        land(to);
        return;
      }
      busy.set(true);
      target.current = to;
      setPage(to);
      if (to > from) {
        setLeaf(from);
        setBase(to);
        angle.set(0);
        angle.set(withTiming(-90, { duration: TURN_MS, easing: turnEasing }));
      } else {
        setLeaf(to);
        angle.set(-90);
        angle.set(withTiming(0, { duration: TURN_MS, easing: turnEasing }));
      }
      timer.current = setTimeout(() => {
        timer.current = null;
        land(to);
      }, TURN_MS);
    },
    [count, reduced, angle, busy, land],
  );

  // Switching from the scroll layout: open at that page without a turn.
  const jumpTo = useCallback(
    (to: number) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      land(Math.max(0, Math.min(count - 1, to)));
    },
    [count, land],
  );

  const next = useCallback(() => goTo(target.current + 1), [goTo]);
  const prev = useCallback(() => goTo(target.current - 1), [goTo]);

  // Called on the JS thread when a drag starts: draw the right pages under and on the leaf.
  const beginDrag = useCallback((d: number) => {
    const from = target.current;
    if (d === 1) {
      setLeaf(from);
      setBase(from + 1);
    } else {
      setLeaf(from - 1);
      setBase(from);
    }
  }, []);

  const endDrag = useCallback(
    (d: number, commit: boolean) => {
      const from = target.current;
      if (commit) haptic('light');
      land(commit ? from + d : from);
    },
    [land],
  );

  const pan = usePanGesture({
    enabled: swipeEnabled,
    activeOffsetX: [-12, 12],
    failOffsetY: [-12, 12], // vertical drags stay with the page's own scrolling
    onActivate: () => {
      'worklet';
      // The direction is decided on the first movement: translation can still be 0 at activation.
      dir.set(busy.get() ? 0 : PENDING);
    },
    onUpdate: (e) => {
      'worklet';
      let d = dir.get();
      if (d === PENDING) {
        if (e.translationX === 0) return;
        d = e.translationX < 0 ? 1 : -1;
        if ((d === 1 && !canFwd.get()) || (d === -1 && !canBack.get())) {
          dir.set(0);
          return;
        }
        dir.set(d);
        scheduleOnRN(beginDrag, d);
      }
      if (d === 0) return;
      const w = width.get();
      // Forward: the edge starts at the right and follows the finger left. Back: it starts at the spine.
      angle.set(edgeAngle(d === 1 ? w + e.translationX : e.translationX, w));
    },
    onDeactivate: (e) => {
      'worklet';
      const d = dir.get();
      if (d === 0 || d === PENDING) {
        dir.set(0);
        return;
      }
      dir.set(0);
      busy.set(true);
      const commit = e.canceled ? false : shouldCommit(d === 1 ? 1 : -1, angle.get(), e.velocityX);
      const to = d === 1 ? (commit ? -90 : 0) : commit ? 0 : -90;
      // Hand the finger's speed to the settle so drag and animation have no seam (deg/s, approximate).
      const velocity = (e.velocityX / Math.max(1, width.get())) * 90;
      angle.set(
        withSpring(to, { velocity, damping: 28, stiffness: 260, mass: 1, overshootClamping: true }, () => {
          scheduleOnRN(endDrag, d, commit);
        }),
      );
    },
  });

  const leafStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 2400 }, { rotateY: `${angle.get()}deg` }],
  }));
  // The turning leaf darkens as it tilts away from the light.
  const shadeStyle = useAnimatedStyle(() => ({ opacity: interpolate(angle.get(), [-90, 0], [0.35, 0]) }));

  return { page, base, leaf, leafStyle, shadeStyle, next, prev, jumpTo, pan, width };
}

/**
 * Draws the resting page and, while turning, the moving leaf. The leaf follows a horizontal drag.
 * Each page keeps its own view (keyed by page number, in page order, stacked with zIndex), so the
 * page being lifted keeps its scroll position and a newly shown page opens at the top.
 */
export function PageTurnView({ turn, renderPage }: { turn: ReturnType<typeof usePageTurn>; renderPage: (index: number) => React.ReactNode }) {
  const { width, base, leaf } = turn;
  const shown = leaf === null ? [base] : [base, leaf].sort((a, b) => a - b);
  return (
    <GestureDetector gesture={turn.pan}>
      <View style={styles.turnArea} onLayout={(e) => width.set(e.nativeEvent.layout.width - EDGE)}>
        {shown.map((index) =>
          index === leaf ? (
            <Animated.View key={index} pointerEvents="none" style={[StyleSheet.absoluteFill, styles.turningLeaf, turn.leafStyle]}>
              {renderPage(index)}
              <Animated.View style={[StyleSheet.absoluteFill, styles.turnShade, turn.shadeStyle]} />
            </Animated.View>
          ) : (
            <Animated.View key={index} style={StyleSheet.absoluteFill}>
              {renderPage(index)}
            </Animated.View>
          ),
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  grow: { flexGrow: 1 },
  edge: { position: 'absolute', left: 0, borderTopRightRadius: 3, borderBottomRightRadius: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(60, 40, 20, 0.12)' },
  leaf: { marginRight: EDGE, marginBottom: EDGE, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  spine: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 1 },
  rule: { height: StyleSheet.hairlineWidth, opacity: 0.4, alignSelf: 'stretch' },
  turnArea: { flex: 1 },
  turningLeaf: { transformOrigin: 'left center', zIndex: 1 },
  turnShade: { backgroundColor: '#000', right: EDGE, bottom: EDGE, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
});
