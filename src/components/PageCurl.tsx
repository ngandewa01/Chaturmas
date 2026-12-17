import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { CONE_GAMMA, ROLL_R, coneCurl, foldPose } from './curlGeometry';

/**
 * A page curling over, in the manner of StPageFlip (github.com/Nodlik/StPageFlip) and Kindle: a corner
 * is pulled to a point F, the fold is the perpendicular bisector of the move, and the part of the sheet
 * beyond the fold is carried across it. Along the fold the paper does not crease but rolls round a
 * cylinder of radius ROLL_R, so the underside curves, brightens at the top of the roll and darkens as
 * it turns away, and the mirrored text shows faintly on it. As on a Kindle, the paper beyond the roll is
 * not drawn lying flat: it is rolled up in the tube, so the page behind the fold stays clean.
 *
 * It needs no clip polygons. A frame is moved to the fold's midpoint M and rotated so its local +x
 * axis is the fold's normal. Overflow-hidden windows of that frame show the page: the part not yet
 * lifted (x < u0), the roll (ROLL_STRIPS thin strips, each foreshortened by cos of its angle round the
 * cylinder, x from u0 to u0 + ROLL_R).
 * Only transforms and two widths animate.
 */

export { LEAN, LIFT, ROLL_R, foldPose } from './curlGeometry';

export const ROLL_STRIPS = 12;
const ROLL_S = (Math.PI * ROLL_R) / ROLL_STRIPS; // page length carried by one strip

/**
 * Inputs of the curl shader for turn progress p: the cone's apex (where the fold leaves the page), the unit
 * vector t along the fold, the unit normal n pointing at the lifted part, the cone's half-angle, and `lift`,
 * how much of the flap shows (a corner lift shows it; a mid-height drag is mostly the roll).
 */
export function curlUniforms(p: number, w: number, h: number, grab: number, lean: number) {
  'worklet';
  const c = coneCurl(p, w, h, grab, lean);
  if (!c.ok) return { ax: 1e6, ay: 0, tx: 0, ty: -1, nx: 1, ny: 0, gamma: CONE_GAMMA, lift: 0, ok: false }; // no fold: the apex is far off the page, which stays flat
  return { ax: c.ax, ay: c.ay, tx: c.tx, ty: c.ty, nx: c.nx, ny: c.ny, gamma: CONE_GAMMA, lift: c.lift, ok: true };
}

/** The fold's shadow fades in as the page lifts and out as it leaves. */
export function foldShadow(p: number) {
  'worklet';
  return Math.min(1, p * 10) * Math.min(1, (1 - p) * 5);
}

/** A length that reaches every corner of a w x h page from any fold point on it. */
export const foldReach = (w: number, h: number) => Math.ceil(Math.hypot(w, h));

export type PageSize = { w: number; h: number };

/** Hides a static copy of the page from screen readers and touches. */
function Copy({ children }: { children: React.ReactNode }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={StyleSheet.absoluteFill}>
      {children}
    </View>
  );
}

// Per strip of the roll: its angle round the cylinder, and the look that follows from it.
const STRIPS = Array.from({ length: ROLL_STRIPS }, (_, k) => {
  const theta = ((k + 0.5) * Math.PI) / ROLL_STRIPS;
  const facing = Math.cos(theta) > 0; // showing the printed face (otherwise the underside)
  return {
    k,
    x: ROLL_R * Math.sin(theta), // centre of the strip, measured from where the roll starts
    scale: Math.cos(theta),
    facing,
    // lit at the top of the roll, darker as it turns away from the light
    // Smooth falloff: a soft highlight where the paper faces the light, shadow as it turns away.
    shade: (facing ? 0.12 : 0.2) * Math.pow(1 - Math.sin(theta), 1.6),
    light: facing ? 0.3 * Math.pow(Math.sin(theta), 10) : 0,
  };
});

/**
 * A page that can curl. `page` is the live page (it keeps its own state and scroll), `back` is a static
 * copy used for the roll; give it only while the page is turning. With p at 0 the
 * page lies flat, identical to a plain full-size view.
 */
export function PageFold({
  p,
  grab,
  lean,
  size,
  paper,
  page,
  back,
}: {
  p: SharedValue<number>;
  grab: SharedValue<number>;
  lean: SharedValue<number>;
  size: PageSize;
  paper: string;
  page: React.ReactNode;
  back?: React.ReactNode;
}) {
  const { w, h } = size;
  const reach = foldReach(w, h);
  // Each style reads p and grab itself: Reanimated only watches shared values a style captures directly.
  const frame = useAnimatedStyle(() => {
    const f = foldPose(p.get(), w, h, grab.get(), lean.get());
    return { transform: [{ translateX: f.mx }, { translateY: f.my }, { rotate: `${f.phi}rad` }] };
  });
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${-foldPose(p.get(), w, h, grab.get(), lean.get()).phi}rad` }] }));
    const place = useAnimatedStyle(() => {
    const f = foldPose(p.get(), w, h, grab.get(), lean.get());
    return { transform: [{ translateX: -f.mx }, { translateY: -f.my }] };
  });
  // The windows that end where the roll starts.
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: foldPose(p.get(), w, h, grab.get(), lean.get()).u0 }] }));
  const roll = useAnimatedStyle(() => ({ transform: [{ translateX: foldPose(p.get(), w, h, grab.get(), lean.get()).u0 }] }));
  const unshift = useAnimatedStyle(() => ({ transform: [{ translateX: -foldPose(p.get(), w, h, grab.get(), lean.get()).u0 }] }));
  const shadow = useAnimatedStyle(() => ({ opacity: foldShadow(p.get()) }));

  // A window's right edge is at the fold's roll start (x = 0 slid by u0), so no width ever animates.
  const window = { left: -reach, top: -reach, width: reach, height: 2 * reach };
  const origin = { left: reach, top: reach };
  const sheet = { width: w, height: h };

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.frame, frame]}>
        {/* The part of the page not yet lifted. */}
        <Animated.View style={[styles.half, window, slide]}>
          <Animated.View style={[styles.anchor, unshift]}>
            <Animated.View style={[styles.anchor, origin, upright]}>
              <Animated.View style={[styles.sheet, sheet, place]}>{page}</Animated.View>
            </Animated.View>
          </Animated.View>
        </Animated.View>
        {back ? (
          <>
            {/* The roll, and the shadow it throws on the page below. */}
            <Animated.View pointerEvents="none" style={[styles.anchor, roll]}>
              <Animated.View style={[styles.cast, { top: -reach, height: 2 * reach }, shadow]}>
                <View style={styles.shadow} />
              </Animated.View>
              {STRIPS.map((t) => (
                <View
                  key={t.k}
                  style={[styles.strip, { top: -reach, height: 2 * reach, transform: [{ translateX: t.x }, { scaleX: t.scale }] }]}
                >
                  <Animated.View style={[styles.anchor, unshift]}>
                    <View style={[styles.anchor, { left: -t.k * ROLL_S, top: reach }]}>
                      <Animated.View style={[styles.anchor, upright]}>
                        <Animated.View style={[styles.sheet, sheet, place]}>
                          <Copy>{back}</Copy>
                        </Animated.View>
                      </Animated.View>
                    </View>
                  </Animated.View>
                  {!t.facing ? <View style={[StyleSheet.absoluteFill, { backgroundColor: paper, opacity: 0.74 }]} /> : null}
                  <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: t.shade }]} />
                  {t.light > 0.01 ? <View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', opacity: t.light }]} /> : null}
                </View>
              ))}
            </Animated.View>
          </>
        ) : null}
      </Animated.View>
    </View>
  );
}


const styles = StyleSheet.create({
  // Zero-size, so rotating it turns about its own position.
  frame: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  half: { position: 'absolute', overflow: 'hidden' },
  anchor: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  sheet: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  strip: { position: 'absolute', left: -ROLL_S / 2, width: ROLL_S, overflow: 'hidden' },
  cast: { position: 'absolute', left: ROLL_R, width: 2 },
  shadow: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    boxShadow: '8px 0 20px 2px rgba(0, 0, 0, 0.3)',
  },
});
