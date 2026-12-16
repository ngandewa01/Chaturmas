import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

/**
 * A page folded over along a line, as in StPageFlip (github.com/Nodlik/StPageFlip): the bottom-right
 * corner C is pulled to a point F, the fold is the perpendicular bisector of C-F, the part of the
 * sheet beyond the fold is reflected across it, and the shadow follows the fold.
 *
 * It needs no clip polygons. A frame is moved to the fold's midpoint M and rotated so its local +x
 * axis is the fold's normal. Two overflow-hidden halves of it then hold the page: the half behind
 * the fold shows the page as it was, the half in front shows a mirrored copy (the back of the sheet).
 * Only transforms animate.
 */

/** How far the pulled corner rises as the turn progresses, as a fraction of the page height. */
export const LIFT = 0.16;

/**
 * Where the fold sits for turn progress p (0 flat, 1 turned off the left edge) on a w x h page.
 * The corner starts at the bottom right and is carried to x = -w, rising as it goes, so the fold
 * starts as a diagonal across the corner and ends as a vertical line on the left edge.
 */
export function foldPose(p: number, w: number, h: number) {
  'worklet';
  const fx = w - 2 * w * p;
  const fy = h - LIFT * h * Math.sin(Math.PI * p);
  const dx = w - fx;
  const dy = h - fy;
  return { mx: (w + fx) / 2, my: (h + fy) / 2, phi: Math.atan2(dy, dx), len: Math.hypot(dx, dy) };
}

/** The fold's shadow fades in as the page lifts and out as it leaves. */
export function foldShadow(p: number) {
  'worklet';
  return Math.min(1, p * 10) * Math.min(1, (1 - p) * 5);
}

/** A length that reaches every corner of a w x h page from any fold point on it. */
export const foldReach = (w: number, h: number) => Math.ceil(Math.hypot(w, h));

export type PageSize = { w: number; h: number };

/**
 * A page that can fold. `page` is the live page (it keeps its own state and scroll), `back` is
 * a static copy that is mirrored to make the underside; give it only while the page is turning.
 * With p at 0 the page lies flat, identical to a plain full-size view.
 */
export function PageFold({
  p,
  size,
  paper,
  page,
  back,
}: {
  p: SharedValue<number>;
  size: PageSize;
  paper: string;
  page: React.ReactNode;
  back?: React.ReactNode;
}) {
  const { w, h } = size;
  const reach = foldReach(w, h);
  const frame = useAnimatedStyle(() => {
    const f = foldPose(p.get(), w, h);
    return { transform: [{ translateX: f.mx }, { translateY: f.my }, { rotate: `${f.phi}rad` }] };
  });
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${-foldPose(p.get(), w, h).phi}rad` }] }));
  const mirrored = useAnimatedStyle(() => ({
    transform: [{ scaleX: -1 }, { rotate: `${-foldPose(p.get(), w, h).phi}rad` }],
  }));
  const place = useAnimatedStyle(() => {
    const f = foldPose(p.get(), w, h);
    return { transform: [{ translateX: -f.mx }, { translateY: -f.my }] };
  });
  const shadow = useAnimatedStyle(() => ({ opacity: foldShadow(p.get()) }));

  const behind = { left: -reach, top: -reach, width: reach, height: 2 * reach }; // local x < 0
  const ahead = { left: 0, top: -reach, width: reach, height: 2 * reach }; // local x > 0
  const origin = { left: reach, top: reach };
  const sheet = { width: w, height: h };

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.frame, frame]}>
        {/* The page as it was, behind the fold. */}
        <View style={[styles.half, behind]}>
          <Animated.View style={[styles.anchor, origin, upright]}>
            <Animated.View style={[styles.sheet, sheet, place]}>{page}</Animated.View>
          </Animated.View>
        </View>
        {/* Shadow cast on the page below, in front of the fold. */}
        {back ? (
          <Animated.View pointerEvents="none" style={[styles.half, ahead, shadow]}>
            <View style={styles.shadow} />
          </Animated.View>
        ) : null}
        {/* The underside: a mirrored copy, faded towards blank paper. */}
        {back ? (
          <View pointerEvents="none" style={[styles.half, behind]}>
            <Animated.View style={[styles.anchor, origin, mirrored]}>
              <Animated.View style={[styles.sheet, sheet, place]}>
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  pointerEvents="none"
                  style={StyleSheet.absoluteFill}
                >
                  {back}
                </View>
                <View style={[styles.underside, { backgroundColor: paper }]} />
              </Animated.View>
            </Animated.View>
            {/* A hairline on the fold hides the rough edge a rotated clip can leave. */}
            <View style={styles.crease} />
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const EDGE = 8; // keep in step with BookPage: room for the stacked page edges

const styles = StyleSheet.create({
  // Zero-size, so rotating it turns about its own position.
  frame: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  half: { position: 'absolute', overflow: 'hidden' },
  anchor: { position: 'absolute', width: 0, height: 0 },
  sheet: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  underside: { position: 'absolute', top: 0, left: 0, right: EDGE, bottom: EDGE, opacity: 0.82 },
  shadow: {
    position: 'absolute',
    left: -2,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    boxShadow: '0 0 22px 8px rgba(0, 0, 0, 0.32)',
  },
  crease: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 1.5, backgroundColor: 'rgba(0, 0, 0, 0.16)' },
});
