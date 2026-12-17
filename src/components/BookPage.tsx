import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GestureDetector, usePanGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { AppText } from './AppText';
import type { SkImage } from '@shopify/react-native-skia';
import { LiftedPaper, PageFold, type Bleed, type CurlHold, type PageSize } from './PageCurl';
import { CATCH_UP, CATCH_UP_BACK, grabPoint, heldPoint, heldVelocity, shouldCommit, turnedPoint } from './curlGeometry';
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

const TURN_MS = 520;
const PENDING = 2;
/** Space left above and below the page while the menu is open. */
const SHRINK_MARGIN = 12;
const shrinkEasing = Easing.bezier(0.23, 1, 0.32, 1); // ease-out: the strip answers the tap at once
// The page moves across the screen, so it uses ease-in-out rather than the UI ease-out.
const turnEasing = Easing.bezier(0.77, 0, 0.175, 1);
const arcEasing = Easing.bezier(0.45, 0, 0.55, 1);
/** An arrow turn takes the page near its bottom corner, as a thumb would, and lifts it a little on the way across. */
const ARROW_HOLD = 0.86;
const ARROW_LIFT = 0.12;
/** The settle after a drag: quick, and without overshoot, which would show the turn going back on itself. */
const SETTLE = { damping: 28, stiffness: 260, mass: 1, overshootClamping: true };
const NO_BLEED: Bleed = { left: 0, top: 0, right: 0, bottom: 0 };

/** The paper of a page area: all of it, as the page lies flat with no stacked edges beside it. */
const paperOf = (w: number, h: number): PageSize => {
  'worklet';
  return { w: Math.max(1, w), h: Math.max(1, h) };
};

/**
 * Where a point of the page area falls on the page, while the page is drawn at `scale` about the area's centre
 * and moved down by `shift` (PageTurnView's shrink, while the menu is open).
 */
export function onPage(x: number, y: number, w: number, h: number, scale: number, shift: number) {
  'worklet';
  return { x: w / 2 + (x - w / 2) / scale, y: h / 2 + (y - h / 2 - shift) / scale };
}

/**
 * How far the GPU canvas must reach past a w x h page area, in its own (page) pixels, while it is drawn at `scale`
 * about the area's centre and moved down by `shift` (the shrink, while the menu is open), so that on screen it
 * still reaches `bleed` past the area: the screen's edges. Scaled down, a canvas that reached only `bleed` would
 * stop `scale` x `bleed` from the smaller page and cut the curl off. Never less than `bleed`.
 */
export function canvasBleed(bleed: Bleed, w: number, h: number, scale: number, shift: number): Bleed {
  if (scale >= 1 && shift === 0) return bleed;
  const s = Math.max(scale, 1e-3);
  // A side `half` from the centre, `away` further from it on screen because of the shift.
  const reach = (half: number, side: number, away: number) => Math.max(side, (half + side + away) / s - half);
  return {
    left: reach(w / 2, bleed.left, 0),
    right: reach(w / 2, bleed.right, 0),
    top: reach(h / 2, bleed.top, shift),
    bottom: reach(h / 2, bleed.bottom, -shift),
  };
}

/** The soft shadow under the flat page (the GPU curl draws it once, fixed, behind the page that sweeps over it). */
function PageShadow({ shadow }: { shadow: string }) {
  return <View style={[styles.fixedShadow, { boxShadow: shadow }]} />;
}

/** Whether a page draws its own shadow. The GPU curl turns this off and draws one fixed shadow instead. */
const PageShadowContext = React.createContext(true);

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
  const ownShadow = React.useContext(PageShadowContext);
  return (
    <View style={grows ? { minHeight } : styles.wrap}>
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
            boxShadow: `${ownShadow ? `${drop}, ` : ''}inset 22px 0 24px -16px ${paper.gutter}`,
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

/** Which part of the page a tap landed on: the outer 28% on each side turn the page, the middle opens the menu. */
export function tapZone(x: number, width: number): -1 | 0 | 1 {
  'worklet';
  if (x < width * 0.28) return -1;
  if (x > width * 0.72) return 1;
  return 0;
}

/**
 * Page-turn state and gesture. A drag takes hold of the page where the finger came down (the fore-edge at
 * that height, or a corner near the top or bottom: grabPoint) and carries that point under the finger, on the
 * UI thread, so the paper follows without React renders (curlGeometry.ts). On release the held point springs
 * on from its own speed: off the left edge if the finger travelled 40% of the page width or flicked that way,
 * otherwise back to where it was held. A turn back brings the previous page in from off the left edge the
 * same way. The arrows animate the same turn, held near the bottom corner. Reduced motion keeps dragging
 * (direct manipulation) but taps swap instantly.
 */
export function usePageTurn(count: number, { swipeEnabled = true, initialPage = 0 }: { swipeEnabled?: boolean; initialPage?: number } = {}) {
  const reduced = useReducedMotion();
  const start = Math.max(0, Math.min(count - 1, Math.floor(initialPage) || 0));
  const [page, setPage] = useState(start); // the page being read
  const [base, setBase] = useState(start); // the page drawn underneath the moving leaf
  const [leaf, setLeaf] = useState<number | null>(null);
  const [turningBack, setTurningBack] = useState(false); // the leaf is the previous page, coming back over the one being read
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [size, setSize] = useState<PageSize>({ w: screenW, h: screenH }); // corrected on layout
  // The turning leaf: its held point (hx, hy), in page pixels, is drawn at (fx, fy).
  const hx = useSharedValue(0);
  const hy = useSharedValue(0);
  const fx = useSharedValue(0);
  const fy = useSharedValue(0);
  // A drag: where the held point was drawn when it took hold, where the finger came down, and where the finger
  // was as the drag took hold (the catch-up is measured from there).
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const downX = useSharedValue(0);
  const downY = useSharedValue(0);
  const fromX = useSharedValue(0);
  const fromY = useSharedValue(0);
  const width = useSharedValue(1); // the page area
  const height = useSharedValue(1);
  // While the menu is open PageTurnView draws the page smaller (`shrink`): its scale about the centre and its shift
  // down. A drag maps the finger back onto the page through them, so the held point stays under it.
  const zoom = useSharedValue(1);
  const zoomY = useSharedValue(0);
  const dir = useSharedValue(0); // 1 forward, -1 back, PENDING direction not yet known, 0 no drag
  const busy = useSharedValue(false); // a turn is animating
  const settling = useSharedValue(0); // springs still running after a drag: the turn lands when both have finished
  const canFwd = useSharedValue(start < count - 1);
  const canBack = useSharedValue(start > 0);
  const target = useRef(start);
  const dragFrom = useRef<number | null>(null); // the page a drag started from, until it lands
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hold = useMemo<CurlHold>(() => ({ hx, hy, fx, fy }), [hx, hy, fx, fy]);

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
      // Held near the bottom corner and carried off the left edge (or back from there), lifting on the way.
      const sheet = paperOf(width.get(), height.get());
      const held = grabPoint(sheet.w, ARROW_HOLD * sheet.h, sheet.w, sheet.h);
      const away = turnedPoint(held.x, held.y, sheet.w);
      const forward = to > from;
      hx.set(held.x);
      hy.set(held.y);
      fx.set(forward ? held.x : away.x);
      fx.set(withTiming(forward ? away.x : held.x, { duration: TURN_MS, easing: turnEasing }));
      fy.set(held.y);
      fy.set(
        withSequence(
          withTiming(held.y - ARROW_LIFT * sheet.h, { duration: TURN_MS / 2, easing: arcEasing }),
          withTiming(held.y, { duration: TURN_MS / 2, easing: arcEasing }),
        ),
      );
      setTurningBack(!forward);
      if (forward) {
        setLeaf(from);
        setBase(to);
      } else {
        setLeaf(to);
      }
      timer.current = setTimeout(() => {
        timer.current = null;
        land(to);
      }, TURN_MS);
    },
    [count, reduced, busy, land, width, height, hx, hy, fx, fy],
  );

  // Switching from the scroll layout, or the scrubber: open at that page without a turn. A drag still going on is
  // let go of: its finger no longer moves the page, and lifting it does nothing (it would otherwise leave the
  // turn marked busy for good, with no landing to clear it).
  const jumpTo = useCallback(
    (to: number) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      dir.set(0);
      dragFrom.current = null; // a drag still settling must not land afterwards
      land(Math.max(0, Math.min(count - 1, to)));
    },
    [count, land, dir],
  );

  const next = useCallback(() => goTo(target.current + 1), [goTo]);
  const prev = useCallback(() => goTo(target.current - 1), [goTo]);

  // Called on the JS thread when a drag starts: draw the right pages under and on the leaf.
  const beginDrag = useCallback((d: number) => {
    const from = target.current;
    dragFrom.current = from;
    setTurningBack(d === -1);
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
      const from = dragFrom.current;
      dragFrom.current = null;
      if (from === null) return;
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
      const sheet = paperOf(width.get(), height.get());
      // Positions and travel are in page pixels: the page may be drawn smaller (zoom).
      const s = zoom.get();
      if (d === PENDING) {
        if (e.translationX === 0) return;
        d = e.translationX < 0 ? 1 : -1;
        if ((d === 1 && !canFwd.get()) || (d === -1 && !canBack.get())) {
          dir.set(0);
          return;
        }
        dir.set(d);
        // Take hold where the finger came down. A forward turn starts with the page lying flat; a turn back
        // brings the previous page in from where a forward turn leaves it, off the left edge.
        const at = onPage(e.x, e.y, width.get(), height.get(), s, zoomY.get());
        const x0 = at.x - e.translationX / s;
        const y0 = at.y - e.translationY / s;
        const held = grabPoint(x0, y0, sheet.w, sheet.h);
        const start = d === 1 ? held : turnedPoint(held.x, held.y, sheet.w);
        hx.set(held.x);
        hy.set(held.y);
        startX.set(start.x);
        startY.set(start.y);
        downX.set(x0);
        downY.set(y0);
        // The catch-up starts here, from where the finger is as the drag takes hold, not from where it came down:
        // the pan reports nothing until the finger has moved past activeOffsetX, and measured from the touch that
        // much of the catch-up would show at once, on the first frame. So the first frame is the page as it lay.
        fromX.set(at.x);
        fromY.set(at.y);
        scheduleOnRN(beginDrag, d);
      }
      if (d === 0) return;
      // The finger: where it came down plus how far it has travelled. Not e.x and e.y, which jump when a second
      // finger touches the page or one lifts (to the newest finger, or the fingers' middle); the travel does not.
      // (On a device the pan's travel restarts from 0 as it activates, so "came down" is in effect where it
      // activated. The finger comes out the same either way.)
      const x = downX.get() + e.translationX / s;
      const y = downY.get() + e.translationY / s;
      const drawn = heldPoint(startX.get(), startY.get(), fromX.get(), fromY.get(), x, y, sheet.w, d === 1 ? CATCH_UP : CATCH_UP_BACK);
      fx.set(drawn.x);
      fy.set(drawn.y);
    },
    onDeactivate: (e) => {
      'worklet';
      const d = dir.get();
      dir.set(0);
      if (d !== 1 && d !== -1) return;
      busy.set(true);
      const sheet = paperOf(width.get(), height.get());
      const s = zoom.get();
      const x = downX.get() + e.translationX / s; // the finger, as in onUpdate
      const y = downY.get() + e.translationY / s;
      const commit = !e.canceled && shouldCommit(d, (-d * e.translationX) / s, e.velocityX / s, sheet.w);
      // Turned, the held point ends off the left edge; otherwise it goes back to where it was held, and the
      // page lies flat again.
      const away = turnedPoint(hx.get(), hy.get(), sheet.w);
      const toX = (d === 1) === commit ? away.x : hx.get();
      // The springs start at the held point's own speed (the finger's and the catch-up's), so a release that
      // carries on the way the page goes has no seam. One that goes against it (say, a turn that commits while
      // the finger was moving back) starts from rest: Reanimated drops a starting speed away from the target.
      const rate = d === 1 ? CATCH_UP : CATCH_UP_BACK;
      const v = heldVelocity(startX.get(), startY.get(), fromX.get(), fromY.get(), x, y, e.velocityX / s, e.velocityY / s, sheet.w, rate);
      // The shape depends on both springs, so the turn lands only when both have finished: landing on the first
      // would flatten a page the other is still lifting.
      settling.set(2);
      const settled = (finished?: boolean) => {
        if (!finished) return;
        const left = settling.get() - 1;
        settling.set(left);
        if (left === 0) scheduleOnRN(endDrag, d, commit);
      };
      fy.set(withSpring(hy.get(), { ...SETTLE, velocity: v.y }, settled));
      fx.set(withSpring(toX, { ...SETTLE, velocity: v.x }, settled));
    },
  });

  return { count, page, base, leaf, turningBack, hold, width, height, zoom, zoomY, size, setSize, next, prev, jumpTo, pan };
}

/** How long a scrolled page must be still before it is captured again. */
export const SCROLL_SETTLE_MS = 120;

/** A page that scrolls inside itself tells the turn view when a scroll begins and ends, so its texture can be refreshed. */
export interface PageScrollEvents {
  begin: (index: number) => void;
  end: (index: number) => void;
}
const PageScrollContext = createContext<PageScrollEvents>({ begin: () => {}, end: () => {} });
export const usePageScrollEvents = () => useContext(PageScrollContext);

/**
 * Draws the resting page and, while turning, the page curling over. Each page keeps its own view (keyed by
 * page number, in page order, stacked with zIndex), so the page being lifted keeps its scroll position and a
 * newly shown page opens at the top. `renderPage(index, minHeight)` draws a page; with `minHeight` it must be
 * a static, non-scrolling copy (used for the lifted paper of the layered curl, which is only looked at).
 * `bleed` is how far the GPU curl may draw past the page area on each side (to the edges of the screen), so
 * that the frame never seems to cut it off; while the page is shrunk the canvas reaches further, to still meet
 * those edges (canvasBleed). The layered curl's lifted paper is not clipped at all. Views drawn after this one,
 * such as a footer, still draw over both.
 */
export function PageTurnView({
  turn,
  paper,
  renderKey,
  renderPage,
  onTapZone,
  shrink = null,
  bleed = NO_BLEED,
}: {
  turn: ReturnType<typeof usePageTurn>;
  /** While the menu is open the page shrinks to sit between the top bar and the bottom panel (heights given). */
  shrink?: { top: number; bottom: number } | null;
  /** A tap on the page: -1 the left edge, 0 the middle, 1 the right edge (see `tapZone`). */
  onTapZone?: (zone: -1 | 0 | 1) => void;
  /** Colour of the page's underside. */
  paper: string;
  /** Changes whenever a page would look different (text size, spacing, paper): page textures are rebuilt. */
  renderKey: string;
  renderPage: (index: number, minHeight?: number) => React.ReactNode;
  bleed?: Bleed;
}) {
  const { drop } = useAppTheme();
  const { count, width, height, base, leaf, turningBack, size, setSize, hold, zoom, zoomY } = turn;
  // Every page but the turning one lies flat: a hold whose point is where it was held.
  const still = useSharedValue(0);
  const rest = useMemo<CurlHold>(() => ({ hx: still, hy: still, fx: still, fy: still }), [still]);
  const sheet = useMemo(() => paperOf(size.w, size.h), [size.w, size.h]);
  const key = `${size.w}x${size.h}:${paper}:${renderKey}`;
  const tap = useTapGesture({
    maxDistance: 10,
    onActivate: (e) => {
      'worklet';
      if (onTapZone) scheduleOnRN(onTapZone, tapZone(e.x, width.get()));
    },
  });
  const gesture = useSimultaneousGestures(turn.pan, tap);
  // Shrink: transforms only, so the page is never resized and its textures stay valid. It scales about its centre,
  // then moves so the centre sits midway between the two bars. It eases in when the menu opens and is undone at
  // once when it closes. The scale and shift live on the turn (zoom, zoomY), so that a drag can undo them.
  const reduced = useReducedMotion();
  const target = shrink ?? { top: 0, bottom: 0 };
  const shrinkScale = size.h > 0 && shrink ? Math.min(1, Math.max(0.55, (size.h - target.top - target.bottom - 2 * SHRINK_MARGIN) / size.h)) : 1;
  const shrinkShift = shrink ? (target.top - target.bottom) / 2 : 0;
  const shrunk = shrink !== null;
  useEffect(() => {
    if (reduced || !shrunk) {
      zoom.set(shrinkScale);
      zoomY.set(shrinkShift);
      return;
    }
    zoom.set(withTiming(shrinkScale, { duration: 220, easing: shrinkEasing }));
    zoomY.set(withTiming(shrinkShift, { duration: 220, easing: shrinkEasing }));
  }, [shrunk, shrinkScale, shrinkShift, reduced, zoom, zoomY]);
  // A page coming back on the layered curl lies flat until its curled pose reaches its views, which is a frame
  // after React shows it. So it goes over the page being read only a frame later, and never shows flat on top.
  // (With the GPU curl it is never raised: the canvas draws it.)
  const coming = leaf !== null && turningBack ? leaf : null;
  const [risen, setRisen] = useState<number | null>(null);
  const [cameBack, setCameBack] = useState<number | null>(coming);
  if (coming !== cameBack) {
    // Another turn, or none: the page now coming back, if any, has not risen yet.
    setCameBack(coming);
    setRisen(null);
  }
  useEffect(() => {
    if (coming === null) return;
    const id = requestAnimationFrame(() => setRisen(coming));
    return () => cancelAnimationFrame(id);
  }, [coming]);
  const pagesStyle = useAnimatedStyle(() => ({ transform: [{ translateY: zoomY.get() }, { scale: zoom.get() }] }));
  const liftStyle = useAnimatedStyle(() => ({ transform: [{ translateY: zoomY.get() }, { scale: zoom.get() }] }));
  const curlStyle = useAnimatedStyle(() => ({ transform: [{ translateY: zoomY.get() }, { scale: zoom.get() }] }));
  // The canvas shrinks with the page, so while the menu is open it reaches further, to still meet the screen's
  // edges. Worked out for the shrink's final scale: while it eases in, the page is larger and the canvas reaches past them.
  const canvasEdges = useMemo(
    () => (shrunk ? canvasBleed(bleed, size.w, size.h, shrinkScale, shrinkShift) : bleed),
    [shrunk, bleed, size.w, size.h, shrinkScale, shrinkShift],
  );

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
  // In-page scrolling. A page that scrolls inside itself changes what it shows without changing `base`, `key` or
  // `leaf`, so nothing used to recapture it: its texture kept the offset it had when the page landed (R1). The page
  // now reports when a scroll begins and ends. From the begin its texture is `dirty` (never used for a curl); while
  // the finger or momentum moves nothing is captured; after the end a short pause recaptures just that page.
  const [scroll, setScroll] = useState({ active: false, n: 0 });
  const [dirty, setDirty] = useState<ReadonlySet<number>>(() => new Set());
  const scrollEvents = useMemo<PageScrollEvents>(() => {
    const mark = (i: number) => setDirty((d) => (d.has(i) ? d : new Set(d).add(i)));
    return {
      begin: (i) => {
        mark(i);
        setScroll((s) => ({ active: true, n: s.n + 1 }));
      },
      end: (i) => {
        mark(i);
        setScroll((s) => ({ active: false, n: s.n + 1 }));
      },
    };
  }, []);
  const done = useRef<{ base: number; key: string } | null>(null); // what the current textures were captured for
  useEffect(() => {
    if (!skia || leaf !== null || scroll.active) return;
    // A new page, size or look: capture the page and its neighbours. Otherwise only the pages that were scrolled.
    const full = done.current === null || done.current.base !== base || done.current.key !== key;
    const wanted = [base - 1, base, base + 1].filter((i) => i >= 0 && i < count && (full || dirty.has(i)));
    if (wanted.length === 0) return;
    let cancelled = false; // set by the cleanup: a newer scroll, turn or setting supersedes this run
    const timer = setTimeout(async () => {
      const fresh: Record<number, SkImage> = {};
      const discard = () => {
        for (const image of Object.values(fresh)) image.dispose();
      };
      for (const index of wanted) {
        const node = nodes.current.get(index);
        if (!node) continue;
        try {
          const image = await skia.makeImageFromView({ current: node } as unknown as React.RefObject<null>);
          if (image) fresh[index] = image;
        } catch {
          discard();
          setCaptureFailed(true); // capture is not available here: keep the layered curl
          return;
        }
        if (cancelled) {
          discard(); // an older capture never replaces a newer state
          return;
        }
      }
      const previous = owned.current;
      const images = full ? fresh : { ...previous, ...fresh };
      owned.current = images;
      done.current = { base, key };
      setTextures({ key, images });
      setDirty((d) => (full ? (d.size === 0 ? d : new Set()) : new Set([...d].filter((i) => !wanted.includes(i)))));
      for (const [index, image] of Object.entries(previous)) if (images[Number(index)] !== image) image.dispose();
    }, full ? 250 : SCROLL_SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [base, leaf, count, key, scroll, dirty]);

  // A page scrolled since it was captured has no valid texture: the layered curl (live pages) is used until it is recaptured.
  const front = leaf !== null && textures.key === key && !dirty.has(leaf) ? textures.images[leaf] : undefined;
  const under = textures.key === key && !dirty.has(base) ? textures.images[base] : undefined;
  const gpu = skia !== null && front !== undefined && under !== undefined;
  // The leaf of a layered turn, whose lifted paper is drawn over the pages: at once on a forward turn, and a frame
  // late on a turn back, when the leaf itself rises (see `risen`).
  const lifted = leaf !== null && !gpu && (!turningBack || risen === leaf) ? leaf : null;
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
    <PageScrollContext.Provider value={scrollEvents}>
    <GestureDetector gesture={gesture}>
      <View
        testID="page-turn"
        style={styles.turnArea}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          width.set(w);
          height.set(h);
          setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
        }}
      >
        {/* The pages, the flat part of a layered curl and its shadows, and the shadow under the pages are clipped to the page area. */}
        <View style={styles.pages} pointerEvents="box-none">
          <Animated.View style={[StyleSheet.absoluteFill, pagesStyle]} pointerEvents="box-none">
            {skia ? <PageShadow shadow={drop} /> : null}
            {shown.map((index) => {
              const turning = index === leaf;
              const resting = index === base || turning;
              const curled = turning && !gpu;
              // A page being turned away is raised over the next one. A page coming back must never cover the page
              // being read while it still lies flat: with the GPU curl it stays under (the canvas, whose first frame
              // comes a little after it appears, draws it); with the layered curl it rises a frame later (`risen`).
              const raised = turning && (turningBack ? !gpu && risen === index : true);
              // Screen readers reach only the pages shown as themselves: the page at rest, and the two pages of a
              // layered turn. A preloaded neighbour (behind the page, for its texture) and the leaf of a GPU turn (a
              // flat page under the canvas, which draws it from its texture) are hidden from them. Capture does not
              // depend on this.
              const hidden = !resting || (turning && gpu);
              return (
                <View
                  key={index}
                  ref={attach(index)}
                  testID={`page-${index}`}
                  collapsable={false}
                  pointerEvents={turning || !resting ? 'none' : 'auto'}
                  accessibilityElementsHidden={hidden}
                  importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
                  style={[StyleSheet.absoluteFill, raised && styles.turningLeaf, !resting && styles.preloaded]}
                >
                  <PageShadowContext.Provider value={skia === null}>
                    <PageFold hold={curled ? hold : rest} size={size} sheet={sheet} page={renderPage(index)} shadows={curled} />
                  </PageShadowContext.Provider>
                </View>
              );
            })}
          </Animated.View>
        </View>
        {/* The layered curl's lifted paper is not clipped, so like the GPU curl it can go past the page area. It shrinks with the pages. */}
        {lifted !== null ? (
          <Animated.View
            style={[StyleSheet.absoluteFill, liftStyle]}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <LiftedPaper
              hold={hold}
              size={size}
              sheet={sheet}
              paper={paper}
              // The lifted paper never carries the page's drop shadow: it would show as a second sheet on the flap.
              back={<PageShadowContext.Provider value={false}>{renderPage(lifted, size.h)}</PageShadowContext.Provider>}
            />
          </Animated.View>
        ) : null}
        {/* The GPU curl is not clipped either: it draws past the page area (bleed). It shrinks with the pages. */}
        {skia ? (
          <Animated.View style={[StyleSheet.absoluteFill, curlStyle]} pointerEvents="none">
            {gpu ? <skia.SkiaCurl hold={hold} size={size} sheet={sheet} bleed={canvasEdges} paper={paper} front={front} under={under} /> : null}
          </Animated.View>
        ) : null}
        {CURL_DEBUG_LABEL ? (
          <View pointerEvents="none" style={styles.debugLabel}>
            <AppText variant="label" style={{ color: '#fff' }}>{curlStatus}</AppText>
          </View>
        ) : null}
      </View>
    </GestureDetector>
    </PageScrollContext.Provider>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  grow: { flexGrow: 1 },
  fixedShadow: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 4 },
  leaf: { borderRadius: 4 },
  spine: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 1 },
  rule: { height: StyleSheet.hairlineWidth, opacity: 0.4, alignSelf: 'stretch' },
  // Not clipped: the GPU curl (bleed) and the layered curl's lifted paper draw past the page area. The pages are clipped by `pages`.
  turnArea: { flex: 1 },
  pages: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden' },
  turningLeaf: { zIndex: 1 },
  debugLabel: { position: 'absolute', bottom: 12, left: 8, zIndex: 5, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  preloaded: { zIndex: -1 }, // behind the current page, drawn in full so it can be captured
});
