/**
 * The page curl's geometry, shared by the GPU shader's inputs (SkiaCurl), the layered fallback (PageCurl),
 * the gesture (BookPage), the offline prototype (docs/page-curl-prototype) and the tests. Plain TypeScript
 * with no React Native in it, so Node can load it.
 *
 * The model, measured on a Kindle page turn (docs/page-curl-prototype/README.md):
 * - The page is held at a point P (a corner, or the fore-edge at the height it was taken) and the finger
 *   carries P to F.
 * - The paper beyond a straight fold line lifts off and rolls round a cylinder lying on the page along that
 *   line. It wraps half a turn, and the rest lies back over the page as a flat flap, back side up: the lifted
 *   paper mirrored across the fold, so nothing stretches and the print on the back is undistorted.
 * - Pulled straight from mid-height, the fold stands upright and the page rolls into a tall ribbon. From a
 *   corner the fold slants across the page; the lifted paper runs out where the fold meets the edges, so the
 *   curl narrows to a point on the edge, and the paper's own edges, arching over the roll, give the flap its
 *   curved outline. The reference is a cylinder in both cases: its outline runs exactly parallel to the fold.
 *
 * Coordinates are page pixels, x right and y down; the page is [0, w] x [0, h]. A pose is a frame on the fold:
 * O on the fold line, t along it, n across it (towards the lifted paper) and the roll's radius r. In that frame
 * a page point is (a, b): a along the fold, b past it. Paper with b <= 0 lies flat, 0 < b < pi r is on the
 * roll and the rest is the flap.
 */

/**
 * The roll's radius once the drag is long, as a fraction of the page width. Measured on the reference: 0.19
 * for a corner lift carried 0.87 of the width, 0.19 for a middle grab carried 0.69.
 */
export const ROLL_MAX = 0.2;
/**
 * How far the held point is carried to finish a turn, in page widths to the left of where it was held: far
 * enough that the roll and its shadow have left the page. A turn back starts from there.
 */
export const TURN_SPAN = 2.2;
/**
 * How quickly the held point catches up with the finger, in page widths of finger travel: a page taken some
 * way in from its edge has its edge brought under the finger over the first part of the drag.
 */
export const CATCH_UP = 0.16;
/** The same for a turn back, whose page comes in from off the left edge: slower, so it does not rush in. */
export const CATCH_UP_BACK = 0.3;
/**
 * How far the fold may lean while the move is short. A finger above or below the held point leans the fold,
 * and a leaning fold lifts more paper towards one end of the edge than at the held point. Held at a corner,
 * the page ends there and nothing more lifts; held partway along the edge, the far end would lift a lot at
 * once, so there the lean is limited to lift at most LEAN times the move more (see curlPose).
 */
export const LEAN = 2;
/** The least distance (px) the held point is taken to be ahead of the finger: a finger past the edge holds it as if just inside. */
export const EDGE_HOLD = 0.5;
/** A move shorter than this (px) leaves the page flat. */
export const FLAT_MOVE = 1;
/** A turn completes when the finger has travelled this fraction of the page width in the turning direction, or on a flick. */
export const COMMIT_DISTANCE = 0.4;
/** A flick this fast (px/s) completes a turn, or cancels it if it goes back the other way. */
export const FLICK_SPEED = 500;

export type CurlPose = {
  /** false: the page lies flat */
  ok: boolean;
  /** a point on the fold line: the foot of the held point */
  ox: number;
  oy: number;
  /** unit vector along the fold */
  tx: number;
  ty: number;
  /** unit normal of the fold, towards the lifted paper */
  nx: number;
  ny: number;
  /** the roll's radius */
  r: number;
};

/** A page lying flat. */
export function flatPose(): CurlPose {
  'worklet';
  return { ok: false, ox: 0, oy: 0, tx: 0, ty: 1, nx: 1, ny: 0, r: 0 };
}

/** Hermite ramp from 0 at e0 to 1 at e1 (e0 > e1 ramps the other way). */
export function smooth(e0: number, e1: number, x: number) {
  'worklet';
  const f = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return f * f * (3 - 2 * f);
}

/**
 * The roll's radius when the held point has been carried a distance d on a page w wide: just under d / pi at
 * first, so the paper can always wrap the half turn and the held point is on the flap, then levelling off at
 * ROLL_MAX of w once the held point is about two thirds of the way across.
 */
export function rollRadius(d: number, w: number) {
  'worklet';
  const rmax = ROLL_MAX * w;
  if (d <= 0 || rmax <= 0) return 0;
  const x = d / (Math.PI * rmax);
  const x3 = x * x * x;
  return (rmax * x) / Math.pow(1 + x3 * x3, 1 / 6);
}

/**
 * The light on the roll, from m = sin^2 of the paper's tilt (0 lying flat, 1 edge-on at the roll's outline):
 * 1 flat, 0.57 edge-on, never black. Fitted to the reference. The shader's light() is the same formula.
 */
export function rollLight(m: number) {
  'worklet';
  const m2 = m * m;
  return 1 - 0.3 * m - 0.13 * m2 * m2;
}

/** How much of the print shows through on the back of the page (the reference: 72% of its contrast). */
export const BACK_INK = 0.72;

export type CurlPoint = {
  /** where the paper is drawn on screen */
  x: number;
  y: number;
  /** its height above the page */
  z: number;
  /** 0 lying flat, 1 on the roll, 2 on the flap */
  layer: 0 | 1 | 2;
  /** on the roll: how far round it the paper has gone (0 where it leaves the page, pi at the top) */
  phi: number;
};

/** Where the paper at page point (x, y) is drawn for a pose. The shader works the same mapping backwards, per pixel. */
export function curlPoint(c: CurlPose, x: number, y: number): CurlPoint {
  'worklet';
  const dx = x - c.ox;
  const dy = y - c.oy;
  const a = dx * c.tx + dy * c.ty;
  const b = dx * c.nx + dy * c.ny;
  if (!c.ok || b <= 0) return { x, y, z: 0, layer: 0, phi: 0 };
  const r = c.r;
  let v: number;
  let z: number;
  let phi: number;
  let layer: 1 | 2;
  if (b < Math.PI * r) {
    phi = b / r;
    v = r * Math.sin(phi);
    z = r * (1 - Math.cos(phi));
    layer = 1;
  } else {
    phi = Math.PI;
    v = Math.PI * r - b;
    z = 2 * r;
    layer = 2;
  }
  return { x: c.ox + c.tx * a + c.nx * v, y: c.oy + c.ty * a + c.ny * v, z, layer, phi };
}

export type CurlHit = {
  /** 'flap': the flap's back; 'back': the back of the paper on the roll (on top); 'inside': the printed face inside the roll; 'page': the flat page; 'next': the page underneath */
  kind: 'flap' | 'back' | 'inside' | 'page' | 'next';
  /** the page point seen (for 'page' and 'next', the screen point itself) */
  px: number;
  py: number;
  /** on the roll: how far round it */
  phi: number;
};

/**
 * What covers screen point (x, y), from the top down, the way the shader works it out: the paper layers that
 * land there (only those on the page) and finally the flat page or the page underneath. The tests check it
 * against curlPoint, and the shader does the same arithmetic.
 */
export function curlLayers(c: CurlPose, x: number, y: number, w: number, h: number): CurlHit[] {
  'worklet';
  const onPage = (px: number, py: number) => px >= 0 && py >= 0 && px <= w && py <= h;
  const hits: CurlHit[] = [];
  if (!c.ok) {
    hits.push({ kind: 'page', px: x, py: y, phi: 0 });
    return hits;
  }
  const v = (x - c.ox) * c.nx + (y - c.oy) * c.ny;
  const r = c.r;
  if (v < 0) {
    // the flat page, under the flap if the mirrored paper is there
    const back = Math.PI * r - 2 * v;
    const qx = x + c.nx * back;
    const qy = y + c.ny * back;
    if (onPage(qx, qy)) hits.push({ kind: 'flap', px: qx, py: qy, phi: Math.PI });
    hits.push({ kind: 'page', px: x, py: y, phi: 0 });
    return hits;
  }
  if (v <= r) {
    const as = Math.asin(v / r);
    const lift = (phi: number) => ({ px: x + c.nx * (r * phi - v), py: y + c.ny * (r * phi - v) });
    const top = lift(Math.PI - as);
    if (onPage(top.px, top.py)) hits.push({ kind: 'back', ...top, phi: Math.PI - as });
    const inside = lift(as);
    if (onPage(inside.px, inside.py)) hits.push({ kind: 'inside', ...inside, phi: as });
  }
  hits.push({ kind: 'next', px: x, py: y, phi: 0 });
  return hits;
}

/**
 * The pose that carries the held point (px, py), on the page's fore-edge, to the finger (fx, fy) on a w x h
 * page, in closed form.
 *
 * The fold is the perpendicular bisector of the move, set back towards the finger by half the paper the roll
 * takes up (pi r / 2), and the radius grows with the move (rollRadius). The held point then lands exactly
 * under the finger, on the flap; only a held point partway along the edge, with the finger well above or
 * below it early in the drag, lags behind it in height until the drag is long enough (LEAN).
 */
export function curlPose(px: number, py: number, fx: number, fy: number, w: number, h: number): CurlPose {
  'worklet';
  if (w <= 0 || h <= 0) return flatPose();
  // A forward turn lifts the paper on the held point's side, towards the finger on its left. A finger level with
  // the edge or past it holds the paper as if just inside: the fold lies level, so a corner lifted straight up or
  // down rolls a strip along the edge, and nothing jumps as the finger crosses the edge.
  const ahead = Math.max(EDGE_HOLD, px - fx);
  // Leaning by dy lifts the end of the edge `far` beyond the held point by about far * dy / ahead more paper.
  // That is kept under LEAN * ahead: dy under LEAN ahead^2 / far, through a smooth limit that leaves small
  // leans exact and allows more lean as the drag gets longer.
  const lift = py - fy; // > 0: the finger is above the held point, which leans the fold to lift the lower end
  const far = Math.max(0, lift > 0 ? h - py : py);
  let dy = lift;
  if (far > 0 && lift !== 0) {
    const q = (Math.abs(lift) * far) / (LEAN * ahead * ahead);
    const q4 = q * q * q * q;
    dy = lift / Math.pow(1 + q4 * q4, 1 / 8);
  }
  const d = Math.hypot(ahead, dy);
  if (d < FLAT_MOVE) return flatPose(); // the paper has not moved yet (the roll would be under a third of a pixel)
  const r = rollRadius(d, w);
  const nx = ahead / d;
  const ny = dy / d;
  const past = (d + Math.PI * r) / 2; // the held point's distance past the fold
  return { ok: true, ox: px - nx * past, oy: py - ny * past, tx: -ny, ty: nx, nx, ny, r };
}

/** The point a touch takes hold of: the fore-edge at the touch's height, drawn smoothly to the corner near the top or bottom. */
export function grabPoint(x: number, y: number, w: number, h: number) {
  'worklet';
  const f = Math.min(1, Math.max(0, y / Math.max(1, h)));
  const yy = Math.min(h, Math.max(0, y));
  const down = smooth(0.62, 0.88, f);
  const up = smooth(0.38, 0.12, f);
  return { x: w, y: yy + (h - yy) * down - yy * up };
}

/**
 * Where the held point is drawn while the finger is down. It starts where it is (so the curl grows from
 * nothing) and catches up with the finger, which then keeps it underneath. `start` is the point's place when
 * the drag took hold, `from` the finger then (not where it came down: the first frame must be `start` itself),
 * (x, y) the finger now, and `rate` how quickly it catches up (CATCH_UP, or CATCH_UP_BACK for a turn back).
 */
export function heldPoint(startX: number, startY: number, fromX: number, fromY: number, x: number, y: number, w: number, rate = CATCH_UP) {
  'worklet';
  const e = Math.exp(-Math.hypot(x - fromX, y - fromY) / Math.max(1, rate * w));
  return { x: x + (startX - fromX) * e, y: y + (startY - fromY) * e };
}

/**
 * How fast the held point is moving (px/s) when the finger at (x, y) moves at (vx, vy): the finger's speed, plus
 * the catch-up's. A released page springs on from this, so the hand-off from finger to spring has no seam.
 * Arguments as for heldPoint.
 */
export function heldVelocity(
  startX: number,
  startY: number,
  fromX: number,
  fromY: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  w: number,
  rate = CATCH_UP,
) {
  'worklet';
  const scale = Math.max(1, rate * w);
  const dx = x - fromX;
  const dy = y - fromY;
  const dist = Math.hypot(dx, dy);
  const e = Math.exp(-dist / scale);
  const grow = dist > 1e-6 ? (dx * vx + dy * vy) / dist : 0; // how fast the finger is getting further from `from`
  const de = (-e / scale) * grow;
  return { x: vx + (startX - fromX) * de, y: vy + (startY - fromY) * de };
}

/** Where the held point goes when the turn completes: off the left edge, far enough that nothing of the curl is left. */
export function turnedPoint(px: number, py: number, w: number) {
  'worklet';
  return { x: px - TURN_SPAN * w, y: py };
}

/**
 * Whether a released drag completes the turn: the finger travelled COMMIT_DISTANCE of the page width in the
 * turning direction (`travel`), or flicked that way. A flick back cancels. `dir` 1 forward, -1 back.
 */
export function shouldCommit(dir: 1 | -1, travel: number, velocityX: number, w: number) {
  'worklet';
  const v = velocityX * -dir; // speed in the turning direction
  if (v < -FLICK_SPEED) return false;
  return v > FLICK_SPEED || travel >= COMMIT_DISTANCE * w;
}
