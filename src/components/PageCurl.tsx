import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

/**
 * A page curling over, in the manner of StPageFlip (github.com/Nodlik/StPageFlip) and Kindle: a corner
 * is pulled to a point F, the fold is the perpendicular bisector of the move, and the part of the sheet
 * beyond the fold is carried across it. Along the fold the paper does not crease but rolls round a
 * cylinder of radius ROLL_R, so the underside curves, brightens at the top of the roll and darkens as
 * it turns away, and the mirrored text is readable on it.
 *
 * It needs no clip polygons. A frame is moved to the fold's midpoint M and rotated so its local +x
 * axis is the fold's normal. Overflow-hidden windows of that frame show the page: the part not yet
 * lifted (x < u0), the roll (ROLL_STRIPS thin strips, each foreshortened by cos of its angle round the
 * cylinder, x from u0 to u0 + ROLL_R) and the flat underside (a mirrored copy, x < u0).
 * Only transforms and two widths animate.
 */

/** How far the pulled corner rises as the turn progresses, as a fraction of the page height. */
export const LIFT = 0.16;

export const ROLL_R = 34;
export const ROLL_STRIPS = 12;
const ROLL_S = (Math.PI * ROLL_R) / ROLL_STRIPS; // page length carried by one strip

/**
 * Where the fold sits for turn progress p (0 flat, 1 turned off the left edge) on a w x h page, when the
 * page is taken at the right edge at height `grab` (0 top, 1 bottom, as a fraction of the page height).
 * The pulled point is carried to x = -w, rising or sinking as it goes by an amount that grows with its
 * distance from mid-height. Taken at mid-height the fold is a vertical line the whole way; taken near
 * a corner it starts as a diagonal across that corner and ends vertical on the left edge. `u0` is where
 * the roll starts along the fold's normal: centred on the fold once the sheet is long enough, growing
 * from nothing at the start.
 */
export function foldPose(p: number, w: number, h: number, grab: number) {
  'worklet';
  const cy = grab * h;
  const tilt = (grab - 0.5) * 2; // -1 top, 0 middle, 1 bottom
  const fx = w - 2 * w * p;
  const fy = cy - tilt * LIFT * h * Math.sin(Math.PI * p);
  const dx = w - fx;
  const dy = cy - fy;
  const len = Math.hypot(dx, dy);
  return { mx: (w + fx) / 2, my: (cy + fy) / 2, phi: Math.atan2(dy, dx), len, u0: -Math.min(len / 2, (Math.PI * ROLL_R) / 2) };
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
 * copy used for the underside and the roll; give it only while the page is turning. With p at 0 the
 * page lies flat, identical to a plain full-size view.
 */
export function PageFold({
  p,
  grab,
  size,
  paper,
  page,
  back,
}: {
  p: SharedValue<number>;
  grab: SharedValue<number>;
  size: PageSize;
  paper: string;
  page: React.ReactNode;
  back?: React.ReactNode;
}) {
  const { w, h } = size;
  const reach = foldReach(w, h);
  // Each style reads p and grab itself: Reanimated only watches shared values a style captures directly.
  const frame = useAnimatedStyle(() => {
    const f = foldPose(p.get(), w, h, grab.get());
    return { transform: [{ translateX: f.mx }, { translateY: f.my }, { rotate: `${f.phi}rad` }] };
  });
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${-foldPose(p.get(), w, h, grab.get()).phi}rad` }] }));
  const mirrored = useAnimatedStyle(() => ({ transform: [{ scaleX: -1 }, { rotate: `${-foldPose(p.get(), w, h, grab.get()).phi}rad` }] }));
  const place = useAnimatedStyle(() => {
    const f = foldPose(p.get(), w, h, grab.get());
    return { transform: [{ translateX: -f.mx }, { translateY: -f.my }] };
  });
  // The windows that end where the roll starts.
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: foldPose(p.get(), w, h, grab.get()).u0 }] }));
  const roll = useAnimatedStyle(() => ({ transform: [{ translateX: foldPose(p.get(), w, h, grab.get()).u0 }] }));
  const unshift = useAnimatedStyle(() => ({ transform: [{ translateX: -foldPose(p.get(), w, h, grab.get()).u0 }] }));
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
            {/* The flat underside: a mirrored copy, faded towards blank paper. */}
            <Animated.View pointerEvents="none" style={[styles.half, window, slide]}>
              <Animated.View style={[styles.anchor, unshift]}>
                <Animated.View style={[styles.anchor, origin, mirrored]}>
                  <Animated.View style={[styles.sheet, sheet, place]}>
                    <Copy>{back}</Copy>
                    <View style={[styles.underside, { backgroundColor: paper }]} />
                  </Animated.View>
                </Animated.View>
              </Animated.View>
              {/* The underside darkens towards the roll, fading with distance from the fold. */}
              {FALLOFF.map((alpha, i) => (
                <View key={i} style={[styles.band, { right: i * BAND, opacity: alpha }]} />
              ))}
              <View style={styles.crease} />
            </Animated.View>
          </>
        ) : null}
      </Animated.View>
    </View>
  );
}

const BAND = 7;
const FALLOFF = [0.2, 0.15, 0.11, 0.08, 0.05, 0.03]; // alpha of each band, from the fold outwards
const EDGE = 8; // keep in step with BookPage: room for the stacked page edges

const styles = StyleSheet.create({
  // Zero-size, so rotating it turns about its own position.
  frame: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  half: { position: 'absolute', overflow: 'hidden' },
  anchor: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  sheet: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  strip: { position: 'absolute', left: -ROLL_S / 2, width: ROLL_S, overflow: 'hidden' },
  underside: { position: 'absolute', top: 0, left: 0, right: EDGE, bottom: EDGE, opacity: 0.8 },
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
  band: { position: 'absolute', top: 0, bottom: 0, width: BAND, backgroundColor: '#000' },
  crease: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 1.5, backgroundColor: 'rgba(0, 0, 0, 0.16)' },
});
