/**
 * The geometry of the page curl, with no React Native in it so the shader prototype can use it too.
 *
 * The page is pulled at a corner C to a point F; the fold is the perpendicular bisector of the move
 * (StPageFlip, github.com/Nodlik/StPageFlip). The lifted paper does not crease there: it rolls round a
 * CONE whose point (the apex A) is where the fold meets the page edge, as on a Kindle. Developed flat,
 * the cone is a fan, so the paper beyond the roll unrolls into a curved flap that narrows to the apex.
 */

/** How far the pulled corner rises as the turn progresses, as a fraction of the page height. */
export const LIFT = 0.16;
/** How strongly the finger's vertical movement (as a fraction of the page height) leans the fold. */
export const LEAN = 0.5;
export const ROLL_R = 28;

/** Half-angle of the cone for a corner lift, in radians. Small: a slender cone, a thin roll that widens away from the apex. */
export const CONE_GAMMA = 0.12;
/** The roll's radius, at UREF pixels from the apex, that every lift aims for. */
const RREF = 48;
const UREF = 400;
/** A middle grab is a cylinder: the cone's apex is this far off the page (a far apex is a cone that hardly widens). */
const CYLINDER_APEX = 2500;

/**
 * Where the fold sits for turn progress p (0 flat, 1 turned off the left edge) on a w x h page, when the
 * page is taken at the right edge at height `grab` (0 top, 1 bottom, as a fraction of the page height).
 * The pulled point is carried to x = -w, rising or sinking as it goes by an amount that grows with its
 * distance from mid-height. Taken at mid-height the fold is a vertical line the whole way; taken near
 * a corner it starts as a diagonal across that corner and ends vertical on the left edge. `u0` is where
 * the layered curl's roll starts along the fold's normal: centred on the fold once the sheet is long
 * enough, growing from nothing.
 */
export function foldPose(p: number, w: number, h: number, grab: number, lean = 0) {
  'worklet';
  const cy = grab * h;
  const tilt = (grab - 0.5) * 2; // -1 top, 0 middle, 1 bottom
  const fx = w - 2 * w * p;
  const fy = cy - (tilt * LIFT - lean * LEAN) * h * Math.sin(Math.PI * p);
  const dx = w - fx;
  const dy = cy - fy;
  const len = Math.hypot(dx, dy);
  return { mx: (w + fx) / 2, my: (cy + fy) / 2, phi: Math.atan2(dy, dx), len, u0: -Math.min(len / 2, (Math.PI * ROLL_R) / 2) };
}

/** Where paper at polar (rho, theta) round the apex lands in the apex frame (u along the fold, v across it). */
export function conePoint(rho: number, theta: number, gamma = CONE_GAMMA) {
  'worklet';
  const s = Math.sin(gamma);
  const c2 = Math.cos(gamma) ** 2;
  const theta0 = Math.PI * s; // the paper is wrapped half way round the cone (phi = pi) at this angle
  if (theta <= theta0) {
    const phi = theta / s;
    return { u: rho * (c2 + s * s * Math.cos(phi)), v: rho * s * Math.sin(phi) };
  }
  return { u: rho * Math.cos(2 * gamma), v: -rho * (theta - theta0) }; // beyond the roll the paper lies back, unrolled
}

/** The fold's end nearest the grabbed corner (the cone's apex), where a line through m with direction t leaves the page. */
function foldEnds(mx: number, my: number, tx: number, ty: number, w: number, h: number) {
  'worklet';
  let lo = -1e9;
  let hi = 1e9;
  if (Math.abs(tx) > 1e-9) {
    const a = (0 - mx) / tx;
    const b = (w - mx) / tx;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
  } else if (mx < 0 || mx > w) return null;
  if (Math.abs(ty) > 1e-9) {
    const a = (0 - my) / ty;
    const b = (h - my) / ty;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
  } else if (my < 0 || my > h) return null;
  return hi - lo > 1e-3 ? { lo, hi } : null;
}

/**
 * The cone curl for turn progress p: the apex (ax, ay), the unit vector t from the apex along the fold into
 * the page, the unit normal n pointing at the lifted part, and the cone's half-angle `gamma` (tiny for a middle
 * grab, which is a cylinder). `ok` is false when there is no fold on the page.
 *
 * Developing the cone puts the pulled corner a little off the finger, so the finger the fold is built
 * from is nudged until the corner lands on the real finger (a few fixed-point steps).
 */
export function coneCurl(p: number, w: number, h: number, grab: number, lean: number, iterations = 10, damping = 0.5) {
  'worklet';
  // a corner lift is a true cone; towards the middle the apex slides away along the fold and the cone becomes a cylinder
  const corner = Math.min(1, Math.max(Math.abs((grab - 0.5) * 2), Math.abs(lean) * 2));
  const kc = Math.min(1, Math.max(0, (corner - 0.3) / 0.55));
  const cone = kc * kc * (3 - 2 * kc);
  const back = CYLINDER_APEX * (1 - cone);
  const gamma = Math.asin(Math.min(0.2, RREF / (back + UREF)));
  const f = foldPose(p, w, h, grab, lean);
  const cx = w;
  const cy = grab * h;
  const fx = 2 * f.mx - cx; // the finger: the corner mirrored in the fold's midpoint
  const fy = 2 * f.my - cy;
  let vx = fx;
  let vy = fy;
  const none = { ok: false, ax: 0, ay: 0, tx: 0, ty: -1, nx: 1, ny: 0, gamma, lift: 1 };
  let out = none;
  for (let i = 0; i < iterations; i++) {
    const dx = cx - vx;
    const dy = cy - vy;
    const len = Math.hypot(dx, dy);
    if (len < 1) return out;
    const nx = dx / len;
    const ny = dy / len;
    const mx = (cx + vx) / 2;
    const my = (cy + vy) / 2;
    let tx = -ny;
    let ty = nx;
    const ends = foldEnds(mx, my, tx, ty, w, h);
    if (!ends) return out; // the nudge went off the page: keep the last good fold
    // the apex is the end towards the grabbed corner's side (bottom for a low grab, top for a high one)
    const lowGrab = grab >= 0.5;
    const loY = my + ty * ends.lo;
    const hiY = my + ty * ends.hi;
    const apexAtLo = lowGrab ? loY > hiY : loY < hiY;
    const sA = apexAtLo ? ends.lo : ends.hi;
    if (!apexAtLo) {
      tx = -tx;
      ty = -ty;
    }
    const ax = mx + (apexAtLo ? tx : -tx) * sA - tx * back;
    const ay = my + (apexAtLo ? ty : -ty) * sA - ty * back;
    // the corner in the apex frame, and where the cone puts it
    const ux = (cx - ax) * tx + (cy - ay) * ty;
    const vv = (cx - ax) * nx + (cy - ay) * ny;
    const rho = Math.hypot(ux, vv);
    const g = conePoint(rho, Math.atan2(vv, ux), gamma);
    const gx = ax + tx * g.u + nx * g.v;
    const gy = ay + ty * g.u + ny * g.v;
    out = { ok: true, ax, ay, tx, ty, nx, ny, gamma, lift: 1 };
    vx += (fx - gx) * damping;
    vy += (fy - gy) * damping;
  }
  return out;
}
