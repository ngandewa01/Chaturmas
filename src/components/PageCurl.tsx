import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { BACK_INK, ROLL_MAX, curlPose, rollLight, type CurlPose } from './curlGeometry';

/**
 * The page curl drawn with views and transforms only, for where the GPU curl (SkiaCurl) cannot run: the web,
 * the unit tests, or a device that cannot load Skia. Same geometry (curlGeometry.ts): the paper beyond the fold
 * rolls round a cylinder and lies back over the page as a mirrored flap.
 *
 * A frame is moved to the fold's point O and turned so that its +x axis is the fold's normal. Overflow-hidden
 * windows of that frame show the page: the part still lying flat (x < 0), the roll (ROLL_STRIPS strips, each
 * foreshortened by the cosine of its angle round the roll, which also mirrors the ones turned over) and the
 * flap (the page mirrored, x < 0 again). Only transforms and opacities animate. It is coarser than the shader:
 * the light on the roll steps from strip to strip.
 *
 * It comes in two parts, drawn in different layers: PageFold, the page in its place (the part lying flat, and
 * the shadows on the page area), and LiftedPaper, the roll and the flap, which must not be clipped to the page
 * area: like the GPU curl, they go past it.
 */

export type PageSize = { w: number; h: number };
/** How far past the page area the GPU curl may draw, on each side. */
export type Bleed = { left: number; top: number; right: number; bottom: number };
/** A turn in progress: the leaf's held point (hx, hy), in page pixels, is drawn at (fx, fy). See curlGeometry.ts. */
export type CurlHold = {
  hx: SharedValue<number>;
  hy: SharedValue<number>;
  fx: SharedValue<number>;
  fy: SharedValue<number>;
};

export const ROLL_STRIPS = 12;

/** A length that reaches every corner of a w x h page from any fold point a turn uses. */
export const foldReach = (w: number, h: number) => Math.ceil(2 * Math.hypot(w, h));

/** The curl's pose for a hold, on paper `sheet` in size. */
export function holdPose(hold: CurlHold, sheet: PageSize): CurlPose {
  'worklet';
  return curlPose(hold.hx.get(), hold.hy.get(), hold.fx.get(), hold.fy.get(), sheet.w, sheet.h);
}

/**
 * Where the fold's frame is: on the fold, or, while the page lies flat, off the page's right side, so that the
 * flat window shows all of it.
 */
function frameOf(hold: CurlHold, sheet: PageSize, size: PageSize) {
  'worklet';
  const c = holdPose(hold, sheet);
  return c.ok ? { x: c.ox, y: c.oy, turn: Math.atan2(c.ny, c.nx) } : { x: 2 * size.w, y: 0, turn: 0 };
}

/**
 * Hides a static copy of the page from screen readers and touches, and keeps it to the page: a copy of a page
 * whose text runs on past its foot is taller than the paper, and that text must not be drawn on the curl.
 */
function Copy({ children }: { children: React.ReactNode }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>
      {children}
    </View>
  );
}

/**
 * Where strip k of the roll goes, for a pose (see RollStrip). The strip is drawn while any of its paper is still on
 * the roll, linearised about its middle, or, once its middle has gone past the roll, about the roll's top, so that
 * its paper beyond carries on as the flap does. `shift` and `scale` place its middle and foreshorten it across the
 * roll (a negative scale mirrors it, turned over); `angle` is how far round the roll that is, pi on top.
 */
export function stripPlacement(c: CurlPose, k: number, strip: number) {
  'worklet';
  if (!c.ok) return { on: false, shift: 0, scale: 1, angle: 0 };
  const mid = (k + 0.5) * strip;
  const roll = Math.PI * c.r; // the paper the half turn takes
  const at = Math.min(mid, roll);
  const angle = at / c.r;
  return { on: k * strip - 1 < roll, shift: c.r * Math.sin(angle) + Math.cos(angle) * (mid - at), scale: Math.cos(angle), angle };
}

type Frame = {
  /** moves a view's origin to the fold and turns it to the fold */
  frame: ReturnType<typeof useAnimatedStyle>;
  /** inside the frame: turns back upright */
  upright: ReturnType<typeof useAnimatedStyle>;
  /** inside upright: puts the page so that the fold's point O is at the origin */
  place: ReturnType<typeof useAnimatedStyle>;
};

function useFoldFrame(hold: CurlHold, sheet: PageSize, size: PageSize): Frame {
  const frame = useAnimatedStyle(() => {
    const f = frameOf(hold, sheet, size);
    return { transform: [{ translateX: f.x }, { translateY: f.y }, { rotate: `${f.turn}rad` }] };
  });
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${-frameOf(hold, sheet, size).turn}rad` }] }));
  const place = useAnimatedStyle(() => {
    const f = frameOf(hold, sheet, size);
    return { transform: [{ translateX: -f.x }, { translateY: -f.y }] };
  });
  return { frame, upright, place };
}

/** The paper: the leaf's own size and its rounded fore-edge corners (BookPage). */
const paperShape = (sheet: PageSize) => ({ width: sheet.w, height: sheet.h, borderTopRightRadius: 4, borderBottomRightRadius: 4 });

/**
 * One strip of the roll: the paper from k to k + 1 strip widths past the fold, drawn where the roll's radius
 * puts it, a hair wider so that neighbouring strips meet without a seam.
 */
function RollStrip({
  k,
  strip,
  reach,
  hold,
  size,
  sheet,
  paper,
  frame,
  back,
}: {
  k: number;
  strip: number;
  reach: number;
  hold: CurlHold;
  size: PageSize;
  sheet: PageSize;
  paper: string;
  frame: Frame;
  back: React.ReactNode;
}) {
  const mid = (k + 0.5) * strip; // the strip's middle, as paper past the fold
  const span = strip + 2;
  // Each style reads the hold itself. Reanimated re-runs a style when shared values in its own closure change; it
  // does not look inside the functions the style calls, so a style that reached the hold only through one would
  // keep its first value for the whole turn.
  const placed = useAnimatedStyle(() => {
    const s = stripPlacement(holdPose(hold, sheet), k, strip);
    return { opacity: s.on ? 1 : 0, transform: [{ translateX: s.on ? s.shift : 0 }, { scaleX: s.on ? s.scale : 1 }] };
  });
  // Turned over, the back of the paper: the print shows through faintly.
  const backside = useAnimatedStyle(() => ({ opacity: Math.cos(stripPlacement(holdPose(hold, sheet), k, strip).angle) < 0 ? 1 - BACK_INK : 0 }));
  const shade = useAnimatedStyle(() => {
    const s = Math.sin(stripPlacement(holdPose(hold, sheet), k, strip).angle);
    return { opacity: 1 - rollLight(s * s) };
  });
  return (
    <Animated.View style={[styles.window, { left: -span / 2, top: -reach, width: span, height: 2 * reach }, placed]}>
      <View style={[styles.anchor, { left: span / 2 - mid, top: reach }]}>
        <Animated.View style={[styles.anchor, frame.upright]}>
          <Animated.View style={[styles.sheet, { width: size.w, height: size.h }, frame.place]}>
            <Copy>{back}</Copy>
            <Animated.View style={[styles.cover, paperShape(sheet), { backgroundColor: paper }, backside]} />
            <Animated.View style={[styles.cover, paperShape(sheet), styles.dark, shade]} />
          </Animated.View>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

/** The flap's place in the fold's frame: the paper past the roll, mirrored across the fold and set back by the half turn (pi r). */
function useFlap(hold: CurlHold, sheet: PageSize) {
  return useAnimatedStyle(() => {
    const c = holdPose(hold, sheet);
    return { opacity: c.ok ? 1 : 0, transform: [{ translateX: c.ok ? Math.PI * c.r : 0 }, { scaleX: -1 }] };
  });
}

/** The windows of the fold's frame. A window's right edge is on the fold line (x = 0 in the frame), so no size ever animates. */
function frameWindows(size: PageSize) {
  const reach = foldReach(size.w, size.h);
  return { reach, half: { left: -reach, top: -reach, width: reach, height: 2 * reach }, origin: { left: reach, top: reach }, area: { width: size.w, height: size.h } };
}

/**
 * A page that can curl, in its place: the part of it still lying flat and, while it curls (`shadows`), the curl's
 * shadows, kept to the page area as the shader keeps them. The paper lifted off it is drawn by LiftedPaper, in a
 * layer of its own. `page` is the live page (it keeps its own state and scroll). `size` is the page area, `sheet`
 * the paper within it (from the same corner). While the pose is flat the page lies flat, identical to a plain
 * full-size view.
 */
export function PageFold({
  hold,
  size,
  sheet,
  page,
  shadows = false,
}: {
  hold: CurlHold;
  size: PageSize;
  sheet: PageSize;
  page: React.ReactNode;
  shadows?: boolean;
}) {
  const frame = useFoldFrame(hold, sheet, size);
  const flap = useFlap(hold, sheet);
  // The roll's shadow on the page underneath, along its outline, growing in with the curl.
  const cast = useAnimatedStyle(() => {
    const c = holdPose(hold, sheet);
    return { opacity: c.ok ? Math.min(1, c.r / 12) : 0, transform: [{ translateX: c.ok ? c.r : 0 }] };
  });
  const { reach, half, origin, area } = frameWindows(size);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.anchor, frame.frame]}>
        {/* The part of the page still lying flat. */}
        <View style={[styles.window, half]}>
          <Animated.View style={[styles.anchor, origin, frame.upright]}>
            <Animated.View style={[styles.sheet, area, frame.place]}>{page}</Animated.View>
          </Animated.View>
        </View>
      </Animated.View>
      {shadows ? (
        // Shadows, kept to the page area as the shader keeps them: the roll's on the page underneath, and the flap's on the flat page.
        <View pointerEvents="none" testID="curl-shadows" style={[styles.window, { left: 0, top: 0 }, area]}>
          <Animated.View style={[styles.anchor, frame.frame]}>
            <Animated.View style={[styles.cast, { top: -reach, height: 2 * reach }, cast]} />
            <View style={[styles.window, half]}>
              <Animated.View style={[styles.anchor, origin, flap]}>
                <Animated.View style={[styles.anchor, frame.upright]}>
                  <Animated.View style={[styles.sheet, area, frame.place]}>
                    <View style={[styles.cover, styles.flapShadow, paperShape(sheet)]} />
                  </Animated.View>
                </Animated.View>
              </Animated.View>
            </View>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * The paper lifted off a curling page: the roll (ROLL_STRIPS strips) and the flap, each showing `back`, a static
 * copy of the page. It is drawn over the pages in a layer that is not clipped to the page area, so that like the
 * GPU curl it can go past it (to the screen's edges, and under the bars). `hold`, `size` and `sheet` are those of
 * the curling page's PageFold.
 */
export function LiftedPaper({
  hold,
  size,
  sheet,
  paper,
  back,
}: {
  hold: CurlHold;
  size: PageSize;
  sheet: PageSize;
  paper: string;
  back: React.ReactNode;
}) {
  const strip = (Math.PI * ROLL_MAX * sheet.w) / ROLL_STRIPS; // the paper one strip carries on a full-size roll
  const frame = useFoldFrame(hold, sheet, size);
  const flap = useFlap(hold, sheet);
  const { reach, half, origin, area } = frameWindows(size);

  return (
    <View pointerEvents="none" testID="lifted-paper" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.anchor, frame.frame]}>
        {Array.from({ length: ROLL_STRIPS }, (_, k) => (
          <RollStrip key={k} k={k} strip={strip} reach={reach} hold={hold} size={size} sheet={sheet} paper={paper} frame={frame} back={back} />
        ))}
        <View style={[styles.window, half]}>
          <Animated.View style={[styles.anchor, origin, flap]}>
            <Animated.View style={[styles.anchor, frame.upright]}>
              <Animated.View style={[styles.sheet, area, frame.place]}>
                <Copy>{back}</Copy>
                <View style={[styles.cover, paperShape(sheet), { backgroundColor: paper, opacity: 1 - BACK_INK }]} />
              </Animated.View>
            </Animated.View>
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Zero-size, so turning or scaling it acts about its own position.
  anchor: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  window: { position: 'absolute', overflow: 'hidden' },
  clip: { overflow: 'hidden' },
  sheet: { position: 'absolute', left: 0, top: 0 },
  cover: { position: 'absolute', left: 0, top: 0 },
  dark: { backgroundColor: '#000' },
  cast: { position: 'absolute', left: -2, width: 2, backgroundColor: 'rgba(0, 0, 0, 0.12)', boxShadow: '6px 0 18px 4px rgba(0, 0, 0, 0.16)' },
  flapShadow: { boxShadow: '0 0 14px 2px rgba(0, 0, 0, 0.12)' },
});
