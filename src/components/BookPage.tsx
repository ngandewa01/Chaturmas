import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { type SharedValue, Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GestureDetector, usePanGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { AppText } from './AppText';
import type { SkImage } from '@shopify/react-native-skia';
import { PageFold, type PageSize } from './PageCurl';
import { loadSkiaCurl } from './skiaLoader';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { haptic } from '@/motion/haptics';
import type { Paper } from '@/theme/tokens';

// The GPU curl, where this device can run it; otherwise the layered React Native curl below is used.
const skia = loadSkiaCurl();
/** Test builds name the curl in use (GPU or layered) in a corner of the page. Turn off for a release. */
const CURL_DEBUG_LABEL = true;

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
/** Page numbers in Devanagari digits, as printed in Marathi books. */
export const toDevanagari = (n: number) => String(n).replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)]);

const EDGE = 8; // room for the stacked page edges on the fore-edge and bottom
const TURN_MS = 520;
const PENDING = 2;
/** How much the pages shrink while the menu is open, and the gap between a page and its neighbour. */
const PEEK_SHRINK = 0.24;
const PEEK_GAP = 14;
const peekEasing = Easing.bezier(0.23, 1, 0.32, 1); // ease-out: the strip answers the tap at once
/** Finger travel, as a fraction of the page width, that carries a turn from start to finish. */
const TRAVEL = 0.85;
// The page moves across the screen, so it uses ease-in-out rather than the UI ease-out.
const turnEasing = Easing.bezier(0.77, 0, 0.175, 1);

/** Whether a page draws its own stacked edges. The GPU curl turns this off and draws one fixed stack instead. */
const PageEdgesContext = React.createContext(true);

/** The stacked page edges on the fore-edge and bottom, drawn back to front: each sits a little further out than the one above it. */
function PageEdges({ color, shadow }: { color: string; shadow?: string }) {
  return (
    <>
      {shadow ? <View style={[styles.fixedShadow, { boxShadow: shadow }]} /> : null}
      {[EDGE, (EDGE * 2) / 3, EDGE / 3].map((offset) => (
        <View key={offset} style={[styles.edge, { top: offset / 2, right: EDGE - offset, bottom: EDGE - offset, backgroundColor: color }]} />
      ))}
    </>
  );
}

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
  const ownEdges = React.useContext(PageEdgesContext);
  return (
    <View style={grows ? { minHeight } : styles.wrap}>
      {ownEdges ? <PageEdges color={paper.edge} /> : null}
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
            boxShadow: `${ownEdges ? `${drop}, ` : ''}inset 22px 0 24px -16px ${paper.gutter}`,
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

/** Slides a page sideways as the menu opens (neighbours only: the current page has offset 0). */
function PeekShift({ p, offset, children }: { p: SharedValue<number>; offset: number; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: offset * p.get() }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="box-none">{children}</Animated.View>;
}

/** Which part of the page a tap landed on: the outer 28% on each side turn the page, the middle opens the menu. */
export function tapZone(x: number, width: number): -1 | 0 | 1 {
  'worklet';
  if (x < width * 0.28) return -1;
  if (x > width * 0.72) return 1;
  return 0;
}

/**
 * How far a drag has carried the turn, 0 to 1. A forward drag starts at 0 and moves left; a drag
 * back starts at 1 (the page waiting off the left edge) and moves right.
 */
export function turnProgress(dir: 1 | -1, translationX: number, width: number) {
  'worklet';
  const travel = Math.max(1, width * TRAVEL);
  const p = dir === 1 ? -translationX / travel : 1 - translationX / travel;
  return Math.min(1, Math.max(0, p));
}

/**
 * Whether a released drag completes the turn: the page has been carried far enough (40% of the way),
 * or the finger flicked in the turning direction.
 */
export function shouldCommit(dir: 1 | -1, p: number, velocityX: number) {
  'worklet';
  const FLICK = 500; // px/s
  const FAR = 0.4;
  if (dir === 1) return velocityX < -FLICK || (p > FAR && velocityX < FLICK);
  return velocityX > FLICK || (p < 1 - FAR && velocityX > -FLICK);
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
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [size, setSize] = useState<PageSize>({ w: screenW, h: screenH }); // corrected on layout
  const p = useSharedValue(0); // how far the leaf has turned: 0 flat, 1 off the left edge
  const grab = useSharedValue(1); // where the page was taken, as a fraction of its height (0 top, 1 bottom)
  const lean = useSharedValue(0); // finger's vertical movement as a fraction of the height: leans the fold
  const height = useSharedValue(1);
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
        p.set(0);
        p.set(withTiming(1, { duration: TURN_MS, easing: turnEasing }));
      } else {
        setLeaf(to);
        p.set(1);
        p.set(withTiming(0, { duration: TURN_MS, easing: turnEasing }));
      }
      timer.current = setTimeout(() => {
        timer.current = null;
        land(to);
      }, TURN_MS);
    },
    [count, reduced, p, busy, land],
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
    failOffsetY: [-28, 28], // mostly vertical drags stay with the page's own scrolling; a thumb's diagonal swipe still turns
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
        // Lift from where the finger came down, anywhere on the page.
        grab.set(Math.min(1, Math.max(0, (e.y - e.translationY) / height.get())));
        lean.set(0);
        p.set(d === 1 ? 0 : 1);
        scheduleOnRN(beginDrag, d);
      }
      if (d === 0) return;
      const w = width.get();
      p.set(turnProgress(d === 1 ? 1 : -1, e.translationX, w));
      lean.set(Math.min(0.35, Math.max(-0.35, e.translationY / Math.max(1, height.get()))));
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
      const commit = e.canceled ? false : shouldCommit(d === 1 ? 1 : -1, p.get(), e.velocityX);
      const to = d === 1 ? (commit ? 1 : 0) : commit ? 0 : 1;
      // Hand the finger's speed to the settle so drag and animation have no seam (progress per second).
      const velocity = -e.velocityX / Math.max(1, width.get() * TRAVEL);
      p.set(
        withSpring(to, { velocity, damping: 28, stiffness: 260, mass: 1, overshootClamping: true }, () => {
          scheduleOnRN(endDrag, d, commit);
        }),
      );
    },
  });

  return { count, page, base, leaf, p, grab, lean, height, size, setSize, next, prev, jumpTo, pan, width };
}

/**
 * Draws the resting page and, while turning, the page folding over. The fold follows a horizontal
 * drag. Each page keeps its own view (keyed by page number, in page order, stacked with zIndex), so
 * the page being lifted keeps its scroll position and a newly shown page opens at the top.
 * `renderPage(index, minHeight)` draws a page; with `minHeight` it must be a static, non-scrolling copy
 * (used for the underside, which is only looked at).
 */
export function PageTurnView({
  turn,
  paper,
  edgeColor,
  renderKey,
  renderPage,
  onTapZone,
  peek = false,
}: {
  turn: ReturnType<typeof usePageTurn>;
  /** The menu is open: the pages shrink and the neighbouring pages show at the sides, as in a Kindle. */
  peek?: boolean;
  /** A tap on the page: -1 the left edge, 0 the middle, 1 the right edge (see `tapZone`). */
  onTapZone?: (zone: -1 | 0 | 1) => void;
  /** Colour of the page's underside. */
  paper: string;
  /** Colour of the stacked page edges (the GPU curl draws them once, fixed, so the curl sweeps over them). */
  edgeColor: string;
  /** Changes whenever a page would look different (text size, spacing, paper): page textures are rebuilt. */
  renderKey: string;
  renderPage: (index: number, minHeight?: number) => React.ReactNode;
}) {
  const { drop } = useAppTheme();
  const { count, width, height, base, leaf, size, setSize, p, grab, lean } = turn;
  const flat = useSharedValue(0);
  const key = `${size.w}x${size.h}:${paper}:${renderKey}`;
  const tap = useTapGesture({
    maxDistance: 10,
    onActivate: (e) => {
      'worklet';
      if (onTapZone) scheduleOnRN(onTapZone, tapZone(e.x, width.get()));
    },
  });
  const gesture = useSimultaneousGestures(turn.pan, tap);
  // Peek: transforms only, so the pages are never resized and their textures stay valid.
  const reduced = useReducedMotion();
  const peekP = useSharedValue(0);
  useEffect(() => {
    peekP.set(reduced ? (peek ? 1 : 0) : withTiming(peek ? 1 : 0, { duration: 220, easing: peekEasing }));
  }, [peek, reduced, peekP]);
  const groupStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 - PEEK_SHRINK * peekP.get() }] }));

  // Textures of the current, previous and next pages, captured while the reader is at rest, so a turn
  // starts with both pages ready and does no work while the finger is down.
  const nodes = useRef(new Map<number, React.ComponentRef<typeof View>>());
  const [textures, setTextures] = useState<{ key: string; images: Record<number, SkImage> }>({ key: '', images: {} });
  const [captureFailed, setCaptureFailed] = useState(false);
  const attach = (index: number) => (node: React.ComponentRef<typeof View> | null) => {
    if (node) nodes.current.set(index, node);
    else nodes.current.delete(index);
  };
  // The images this view owns. Skia images hold pixel memory outside the JS heap, so they are disposed
  // explicitly when replaced, abandoned mid-capture, or when the reader closes, not left to the garbage collector.
  const owned = useRef<Record<number, SkImage>>({});
  useEffect(() => () => {
    for (const image of Object.values(owned.current)) image.dispose();
    owned.current = {};
  }, []);
  useEffect(() => {
    if (!skia || leaf !== null) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const images: Record<number, SkImage> = {};
      const discard = () => {
        for (const image of Object.values(images)) image.dispose();
      };
      for (const index of [base - 1, base, base + 1]) {
        const node = nodes.current.get(index);
        if (index < 0 || index >= count || !node) continue;
        try {
          const image = await skia.makeImageFromView({ current: node } as unknown as React.RefObject<null>);
          if (image) images[index] = image;
        } catch {
          discard();
          setCaptureFailed(true); // capture is not available here: keep the layered curl
          return;
        }
        if (cancelled) {
          discard();
          return;
        }
      }
      const previous = owned.current;
      owned.current = images;
      setTextures({ key, images });
      for (const image of Object.values(previous)) image.dispose();
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [base, leaf, count, key]);

  const front = leaf !== null && textures.key === key ? textures.images[leaf] : undefined;
  const under = textures.key === key ? textures.images[base] : undefined;
  const gpu = skia !== null && front !== undefined && under !== undefined;
  const curlStatus =
    skia === null
      ? 'Skia unavailable: layered curl'
      : captureFailed
        ? 'capture failed: layered curl'
        : leaf !== null
          ? gpu
            ? 'GPU curl'
            : 'pages not ready: layered curl'
          : under === undefined
            ? 'preparing pages…'
            : 'GPU curl ready';

  // With Skia the neighbouring pages stay mounted behind the current one so they can be captured.
  const mounted = new Set([base]);
  if (leaf !== null) mounted.add(leaf);
  if (skia) for (const i of [base - 1, base + 1]) if (i >= 0 && i < count) mounted.add(i);
  const shown = [...mounted].sort((a, b) => a - b);
  return (
    <GestureDetector gesture={gesture}>
      <View
        style={styles.turnArea}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          width.set(w);
          height.set(h);
          setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
        }}
      >
        <Animated.View style={[StyleSheet.absoluteFill, groupStyle]} pointerEvents="box-none">
        {skia ? <PageEdges color={edgeColor} shadow={drop} /> : null}
        {shown.map((index) => {
          const turning = index === leaf;
          const resting = index === base || turning;
          const curled = turning && !gpu;
          return (
            <PeekShift key={index} p={peekP} offset={index < base ? -(size.w + PEEK_GAP) : index > base && !turning ? size.w + PEEK_GAP : 0}>
            <View
              ref={attach(index)}
              collapsable={false}
              pointerEvents={turning || !resting ? 'none' : 'auto'}
              style={[StyleSheet.absoluteFill, turning && styles.turningLeaf, !resting && styles.preloaded]}
            >
              <PageEdgesContext.Provider value={skia === null}>
              <PageFold
                p={curled ? p : flat}
                grab={grab}
                lean={lean}
                size={size}
                paper={paper}
                page={renderPage(index)}
                back={curled ? renderPage(index, size.h) : undefined}
              />
              </PageEdgesContext.Provider>
            </View>
            </PeekShift>
          );
        })}
        </Animated.View>
        {CURL_DEBUG_LABEL ? (
          <View pointerEvents="none" style={styles.debugLabel}>
            <AppText variant="label" style={{ color: '#fff' }}>{curlStatus}</AppText>
          </View>
        ) : null}
        {gpu && skia ? <skia.SkiaCurl p={p} grab={grab} lean={lean} size={size} paper={paper} front={front} under={under} /> : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  grow: { flexGrow: 1 },
  edge: { position: 'absolute', left: 0, borderTopRightRadius: 3, borderBottomRightRadius: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(60, 40, 20, 0.12)' },
  fixedShadow: { position: 'absolute', left: 0, top: 0, right: EDGE, bottom: EDGE, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  leaf: { marginRight: EDGE, marginBottom: EDGE, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  spine: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 1 },
  rule: { height: StyleSheet.hairlineWidth, opacity: 0.4, alignSelf: 'stretch' },
  turnArea: { flex: 1, overflow: 'hidden' },
  turningLeaf: { zIndex: 1 },
  debugLabel: { position: 'absolute', bottom: 12, left: 8, zIndex: 5, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  preloaded: { zIndex: -1 }, // behind the current page, drawn in full so it can be captured
});
