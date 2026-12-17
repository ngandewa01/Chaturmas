import {
  CATCH_UP,
  COMMIT_DISTANCE,
  FLICK_SPEED,
  LEAN,
  ROLL_MAX,
  TURN_SPAN,
  curlLayers,
  curlPoint,
  curlPose,
  grabPoint,
  heldPoint,
  heldVelocity,
  rollLight,
  rollRadius,
  shouldCommit,
  turnedPoint,
  type CurlPose,
} from '@/components/curlGeometry';

// A phone's page, in density-independent pixels.
const W = 360;
const H = 640;

/** The four sample poses of the prototype (held point and finger, in fractions of the page). */
const SAMPLES = [
  { name: 'bottom corner', P: [1, 1], F: [0.226, 0.824] },
  { name: 'top corner', P: [1, 0], F: [0.226, 0.176] },
  { name: 'middle', P: [1, 0.5], F: [0.311, 0.472] },
  { name: 'leaning finger', P: [1, 0.5], F: [0.36, 0.64] },
] as const;

const poseOf = (P: readonly number[], F: readonly number[]) => curlPose(P[0] * W, P[1] * H, F[0] * W, F[1] * H, W, H);

/** A grid of page points `n` across, edges and corners included (inset a hair, so rounding keeps them on the page). */
function pagePoints(n = 40) {
  const m = Math.round((n * H) / W);
  const pts: [number, number][] = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) pts.push([1e-3 + (i / n) * (W - 2e-3), 1e-3 + (j / m) * (H - 2e-3)]);
  return pts;
}

describe('curl pose', () => {
  it('puts the held point under the finger, on the flap, in the sample poses', () => {
    for (const s of SAMPLES) {
      const c = poseOf(s.P, s.F);
      expect(c.ok).toBe(true);
      const g = curlPoint(c, s.P[0] * W, s.P[1] * H);
      expect(g.layer).toBe(2);
      expect(Math.hypot(g.x - s.F[0] * W, g.y - s.F[1] * H)).toBeLessThan(0.01);
    }
  });

  it('keeps a corner under the finger wherever it is carried, and any held point once the lean is small for the drag', () => {
    const fingers = [[0.9, 0.95], [0.5, 0.6], [0.2, 0.9], [-0.4, 0.3], [0.6, 1], [0.97, 0.2]];
    for (const [fx, fy] of fingers) {
      for (const [hy, y] of [[1, fy], [0, 1 - fy]]) {
        // The bottom corner carried up and left, and the top corner carried down and left.
        const c = curlPose(W, hy * H, fx * W, y * H, W, H);
        const g = curlPoint(c, W, hy * H);
        expect(Math.hypot(g.x - fx * W, g.y - y * H)).toBeLessThan(1e-6);
      }
    }
    for (const [hy, fx, fy] of [[0.5, 0.3, 0.55], [0.5, 0.1, 0.42], [0.3, 0.4, 0.35], [0.8, -0.5, 0.6], [0.5, 0.95, 0.5]]) {
      const c = curlPose(W, hy * H, fx * W, fy * H, W, H);
      const g = curlPoint(c, W, hy * H);
      expect(Math.hypot(g.x - fx * W, g.y - fy * H)).toBeLessThan(1e-3);
    }
  });

  it('always carries the held point exactly as far across as the finger', () => {
    for (const hy of [0, 0.2, 0.5, 0.8, 1]) {
      for (const [fx, fy] of [[0.99, 0.9], [0.9, 0.5], [0.5, 0.1], [0.3, 0.9], [-0.4, 0.6], [0.6, 1.2]]) {
        const c = curlPose(W, hy * H, fx * W, fy * H, W, H);
        const g = curlPoint(c, W, hy * H);
        expect(g.x).toBeCloseTo(fx * W, 6);
        // In height it is between where it was held and the finger.
        expect((g.y - hy * H) * (g.y - fy * H)).toBeLessThanOrEqual(1e-9);
      }
    }
  });

  it('keeps a unit fold normal pointing at the held point, with t along the fold', () => {
    for (const s of SAMPLES) {
      const c = poseOf(s.P, s.F);
      expect(Math.hypot(c.nx, c.ny)).toBeCloseTo(1, 12);
      expect(c.tx * c.nx + c.ty * c.ny).toBeCloseTo(0, 12);
      expect((s.P[0] * W - c.ox) * c.nx + (s.P[1] * H - c.oy) * c.ny).toBeGreaterThan(Math.PI * c.r); // the held point is past the roll
    }
  });

  it('lies flat until the finger has moved the paper', () => {
    expect(curlPose(W, H, W, H, W, H).ok).toBe(false);
    expect(curlPose(W, H, W + 40, H, W, H).ok).toBe(false); // straight out to the right: nothing to lift
    expect(curlPose(W, H, W - 0.4, H, W, H).ok).toBe(false);
    expect(curlPose(W, H, W - 2, H, W, H).ok).toBe(true);
    expect(curlPose(W, H * 0.5, W + 40, H * 0.5 - 30, W, H).ok).toBe(false); // held mid-edge, a lift alone moves nothing
  });

  it('lifts a corner straight up into a level roll, with nothing jumping as the finger crosses the edge', () => {
    // Held at the bottom corner, the finger 120 px up, sweeping right across the fore-edge and back.
    const probe = [[W, H], [W, H - 60], [W * 0.5, H], [W * 0.5, H - 100], [0, H]] as const;
    let prev: { x: number; y: number }[] | null = null;
    for (let i = 0; i <= 400; i++) {
      const x = W - 6 + 12 * Math.sin((Math.PI * i) / 400); // W - 6 to W + 6 and back
      const c = curlPose(W, H, x, H - 120, W, H);
      expect(c.ok).toBe(true);
      expect(c.ny).toBeGreaterThan(0.99); // the fold lies level, across the bottom of the page
      const pts = probe.map(([px, py]) => curlPoint(c, px, py));
      if (prev) for (let k = 0; k < pts.length; k++) expect(Math.hypot(pts[k].x - prev[k].x, pts[k].y - prev[k].y)).toBeLessThan(1);
      prev = pts;
    }
    // The corner rises to the finger's height, wherever the finger is across the edge.
    for (const x of [W - 3, W - 0.2, W + 30]) expect(curlPoint(curlPose(W, H, x, H - 120, W, H), W, H).y).toBeCloseTo(H - 120, 1);
  });

  it('grows from nothing: a small move moves the paper only a little', () => {
    // Taken mid-edge, 2 px left and 30 px down: no paper moves more than a few times the 2 px.
    const c = curlPose(W, H * 0.5, W - 2, H * 0.5 + 30, W, H);
    expect(c.ok).toBe(true);
    for (const [x, y] of pagePoints()) {
      const g = curlPoint(c, x, y);
      expect(Math.hypot(g.x - x, g.y - y)).toBeLessThan((1 + 2 * LEAN) * 2 + 0.01);
    }
  });

  it('limits the lean of a page held partway along its edge, so its far end cannot lift all at once', () => {
    for (const hy of [0.2, 0.5, 0.7]) {
      for (const ahead of [1, 3, 12, 40, 120]) {
        for (const lift of [-300, -28, -5, 5, 28, 300]) {
          const c = curlPose(W, hy * H, W - ahead, hy * H - lift, W, H);
          const past = (W - c.ox) * c.nx + (hy * H - c.oy) * c.ny; // the held point's paper past the fold
          for (const y of [0, H]) {
            const corner = (W - c.ox) * c.nx + (y - c.oy) * c.ny;
            expect(corner - past).toBeLessThanOrEqual(LEAN * ahead + 1e-9);
          }
        }
      }
    }
    // 3 px left and 100 px down: the fold stays nearly upright.
    expect(Math.abs(curlPose(W, H * 0.5, W - 3, H * 0.5 + 100, W, H).ny)).toBeLessThan(0.02);
    // A corner lifts freely: up and left from the bottom corner leans the fold as far as the finger asks.
    const corner = curlPose(W, H, W - 3, H - 100, W, H);
    expect(corner.ny).toBeGreaterThan(0.99);
  });

  it('changes smoothly as the finger moves, from a corner lift to past the middle', () => {
    let prev: CurlPose | null = null;
    const probe = [[W, H], [W * 0.8, H * 0.9], [W * 0.5, H * 0.6], [W, H * 0.5]] as const;
    let prevPts: { x: number; y: number }[] | null = null;
    for (let i = 0; i <= 400; i++) {
      const q = i / 400;
      const c = curlPose(W, H, W * (0.98 - 0.9 * q), H * (0.99 - 0.3 * Math.sin(Math.PI * q)), W, H);
      expect(c.ok).toBe(true);
      const pts = probe.map(([x, y]) => curlPoint(c, x, y));
      if (prev && prevPts) {
        expect(c.nx * prev.nx + c.ny * prev.ny).toBeGreaterThan(0.995);
        expect(Math.abs(c.r - prev.r)).toBeLessThan(1);
        // About 0.8 px of finger travel per step: no point of the paper jumps.
        pts.forEach((p, k) => expect(Math.hypot(p.x - prevPts![k].x, p.y - prevPts![k].y)).toBeLessThan(6));
      }
      prev = c;
      prevPts = pts;
    }
  });

  it('blends from a corner lift to a middle grab and on to the other corner as the touch moves along the edge', () => {
    // The same drag (half the width left, a little down) taken at heights from the top to the bottom, as the app
    // does it: grabPoint picks the held point, heldPoint brings it under the finger.
    const probe = pagePoints(8);
    let prev: { x: number; y: number }[] | null = null;
    const steps = 400;
    for (let i = 0; i <= steps; i++) {
      const touch = { x: 0.9 * W, y: (i / steps) * H };
      const finger = { x: touch.x - 0.5 * W, y: touch.y + 0.02 * H };
      const P = grabPoint(touch.x, touch.y, W, H);
      const F = heldPoint(P.x, P.y, touch.x, touch.y, finger.x, finger.y, W);
      const c = curlPose(P.x, P.y, F.x, F.y, W, H);
      expect(c.ok).toBe(true);
      const pts = probe.map(([x, y]) => curlPoint(c, x, y));
      // 1.6 px of touch per step: nothing of the paper moves more than a few times that.
      if (prev) pts.forEach((p, k) => expect(Math.hypot(p.x - prev![k].x, p.y - prev![k].y)).toBeLessThan(12));
      prev = pts;
    }
  });

  it('lifts from the top corner as the mirror image of the bottom corner', () => {
    const bottom = poseOf([1, 1], [0.3, 0.8]);
    const top = poseOf([1, 0], [0.3, 0.2]);
    expect(top.ox).toBeCloseTo(bottom.ox, 9);
    expect(top.oy).toBeCloseTo(H - bottom.oy, 9);
    expect(top.nx).toBeCloseTo(bottom.nx, 12);
    expect(top.ny).toBeCloseTo(-bottom.ny, 12);
    expect(top.r).toBeCloseTo(bottom.r, 12);
    for (const [x, y] of pagePoints(23)) {
      const a = curlPoint(bottom, x, y);
      const b = curlPoint(top, x, H - y);
      expect(b.x).toBeCloseTo(a.x, 6);
      expect(b.y).toBeCloseTo(H - a.y, 6);
      expect(b.layer).toBe(a.layer);
    }
    // The same for a page held partway along the edge, with a lean that is limited.
    const low = curlPose(W, 0.7 * H, 0.9 * W, 0.6 * H, W, H);
    const high = curlPose(W, 0.3 * H, 0.9 * W, 0.4 * H, W, H);
    expect(high.oy).toBeCloseTo(H - low.oy, 9);
    expect(high.ny).toBeCloseTo(-low.ny, 12);
    expect(high.r).toBeCloseTo(low.r, 12);
  });

  it('pulled straight from mid-height, keeps the fold upright: a tall ribbon of even width', () => {
    const c = poseOf([1, 0.5], [0.4, 0.5]);
    expect(c.ny).toBeCloseTo(0, 12);
    // The fore-edge comes down the flap as one straight, upright line, full height: the ribbon is as wide at the
    // top as at the bottom.
    const [topEnd, bottomEnd] = [curlPoint(c, W, 0), curlPoint(c, W, H)];
    expect(topEnd.layer).toBe(2);
    expect(bottomEnd.layer).toBe(2);
    expect(topEnd.x).toBeCloseTo(bottomEnd.x, 9);
    expect(bottomEnd.y - topEnd.y).toBeCloseTo(H, 9);
  });
});

describe('roll radius', () => {
  it('starts at just under d / pi, so the held point always reaches the flap, and levels off at ROLL_MAX', () => {
    expect(rollRadius(0, W)).toBe(0);
    let prev = 0;
    for (let d = 0.5; d < 6 * W; d += 3) {
      const r = rollRadius(d, W);
      expect(r).toBeLessThanOrEqual(d / Math.PI); // equal only to rounding, for tiny d
      expect(r).toBeGreaterThan(prev); // grows with the drag
      expect(r).toBeLessThanOrEqual(ROLL_MAX * W);
      prev = r;
    }
    expect(rollRadius(1, W)).toBeCloseTo(1 / Math.PI, 6);
    expect(rollRadius(TURN_SPAN * W, W)).toBeGreaterThan(0.98 * ROLL_MAX * W);
  });

  it('matches the reference screenshots (1440 px wide): radius 279 px for the corner lift, 272 px for the middle grab', () => {
    // Fitted on the screenshots: the corner carried 1247 px; the middle grab's fore-edge (992, 89) px.
    expect(Math.abs(rollRadius(1247, 1440) - 279)).toBeLessThan(6);
    expect(Math.abs(rollRadius(Math.hypot(992, 89), 1440) - 272)).toBeLessThan(6);
  });
});

describe('what covers each screen point', () => {
  const kindOf = (layer: number, phi: number) => (layer === 2 ? 'flap' : layer === 0 ? 'page' : phi > Math.PI / 2 ? 'back' : 'inside');

  it('finds every piece of paper where curlPoint draws it, in the right layer', () => {
    for (const s of SAMPLES) {
      const c = poseOf(s.P, s.F);
      for (const [x, y] of pagePoints(30)) {
        const g = curlPoint(c, x, y);
        const hits = curlLayers(c, g.x, g.y, W, H);
        const kind = kindOf(g.layer, g.phi);
        const match = hits.find((hit) => hit.kind === kind && Math.hypot(hit.px - x, hit.py - y) < 1e-6);
        expect(match).toBeDefined();
      }
    }
  });

  it('lists the layers from the top down: flap, back of the roll, inside of the roll, then the page', () => {
    const order = ['flap', 'back', 'inside', 'page', 'next'];
    for (const s of SAMPLES) {
      const c = poseOf(s.P, s.F);
      for (let y = 1; y < H; y += 13) {
        for (let x = -40; x < W + 40; x += 7) {
          const hits = curlLayers(c, x, y, W, H);
          const ranks = hits.map((h) => order.indexOf(h.kind));
          expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
          // Every page point it reports really is drawn here.
          for (const h of hits) {
            if (h.kind === 'page' || h.kind === 'next') continue;
            const g = curlPoint(c, h.px, h.py);
            expect(Math.hypot(g.x - x, g.y - y)).toBeLessThan(1e-6);
          }
          expect(['page', 'next']).toContain(hits[hits.length - 1].kind);
        }
      }
    }
  });

  it('leaves a flat page alone', () => {
    const c = curlPose(W, H, W, H, W, H);
    expect(curlLayers(c, 100, 200, W, H)).toEqual([{ kind: 'page', px: 100, py: 200, phi: 0 }]);
    expect(curlPoint(c, 100, 200)).toMatchObject({ x: 100, y: 200, layer: 0 });
  });
});

describe('taking hold of the page', () => {
  it('holds the fore-edge at the height of the touch, and the corner near the top or bottom', () => {
    expect(grabPoint(200, H * 0.5, W, H)).toEqual({ x: W, y: H * 0.5 });
    expect(grabPoint(300, H * 0.95, W, H).y).toBeCloseTo(H, 9);
    expect(grabPoint(300, H * 0.05, W, H).y).toBeCloseTo(0, 9);
    expect(grabPoint(10, -50, W, H).y).toBe(0);
    expect(grabPoint(10, H + 50, W, H).y).toBe(H);
  });

  it('moves smoothly and steadily down the edge as the touch moves down, with no jump at the corners', () => {
    let prev = grabPoint(W, 0, W, H).y;
    for (let i = 1; i <= 1000; i++) {
      const y = grabPoint(W, (i / 1000) * H, W, H).y;
      expect(y).toBeGreaterThanOrEqual(prev - 1e-9);
      expect(y - prev).toBeLessThan(3 * (H / 1000));
      prev = y;
    }
  });

  it('starts where the page was taken and catches up with the finger, which then keeps it underneath', () => {
    const start = { x: W, y: H * 0.5 };
    const down = { x: W * 0.7, y: H * 0.5 };
    expect(heldPoint(start.x, start.y, down.x, down.y, down.x, down.y, W)).toEqual(start);
    const far = heldPoint(start.x, start.y, down.x, down.y, down.x - W * 0.6, down.y + 20, W);
    expect(Math.hypot(far.x - (down.x - W * 0.6), far.y - (down.y + 20))).toBeLessThan(0.05 * W * 0.3);
    // Half the gap is made up in CATCH_UP * ln 2 of the page width.
    const half = heldPoint(start.x, start.y, down.x, down.y, down.x - CATCH_UP * Math.LN2 * W, down.y, W);
    expect(half.x - (down.x - CATCH_UP * Math.LN2 * W)).toBeCloseTo((start.x - down.x) / 2, 6);
  });

  it('reports the held point’s speed, so a released page springs on without a seam', () => {
    const start = { x: W, y: H };
    const down = { x: W * 0.75, y: H * 0.9 };
    const dt = 1e-4;
    for (const [x, y, vx, vy] of [[W * 0.7, H * 0.88, -900, -120], [W * 0.3, H * 0.7, -400, 200], [W * 0.75, H * 0.9 + 1, 0, 300]]) {
      // Central difference over a short move of the finger.
      const a = heldPoint(start.x, start.y, down.x, down.y, x - vx * dt, y - vy * dt, W);
      const b = heldPoint(start.x, start.y, down.x, down.y, x + vx * dt, y + vy * dt, W);
      const v = heldVelocity(start.x, start.y, down.x, down.y, x, y, vx, vy, W);
      expect(v.x).toBeCloseTo((b.x - a.x) / (2 * dt), 1);
      expect(v.y).toBeCloseTo((b.y - a.y) / (2 * dt), 1);
    }
  });
});

describe('finishing a turn', () => {
  it('carries the held point far enough left that nothing of the curl is left on the page', () => {
    for (const hy of [0, 0.3, 0.5, 1]) {
      const held = { x: W, y: hy * H };
      const end = turnedPoint(held.x, held.y, W);
      const c = curlPose(held.x, held.y, end.x, end.y, W, H);
      for (const [x, y] of pagePoints(17)) expect(curlPoint(c, x, y).x).toBeLessThan(0);
      // The roll's outline is off the left edge, its shadow on the next page under half a level of 255 at the edge.
      const outline = c.ox + c.nx * c.r;
      expect(outline).toBeLessThan(0);
      expect(0.12 * Math.exp(outline / (0.235 * c.r))).toBeLessThan(0.5 / 255);
    }
  });

  it('completes past 40% of the width or on a flick, and settles back otherwise', () => {
    const far = COMMIT_DISTANCE * W;
    // Forward: the finger moves left (negative velocity).
    expect(shouldCommit(1, far, 0, W)).toBe(true);
    expect(shouldCommit(1, far - 1, 0, W)).toBe(false);
    expect(shouldCommit(1, 20, -(FLICK_SPEED + 1), W)).toBe(true);
    expect(shouldCommit(1, W, FLICK_SPEED + 1, W)).toBe(false); // flicked back
    // Back: the finger moves right.
    expect(shouldCommit(-1, far, 0, W)).toBe(true);
    expect(shouldCommit(-1, far - 1, 0, W)).toBe(false);
    expect(shouldCommit(-1, 20, FLICK_SPEED + 1, W)).toBe(true);
    expect(shouldCommit(-1, W, -(FLICK_SPEED + 1), W)).toBe(false);
  });
});

describe('light on the roll', () => {
  it('is full where the paper lies flat, never black, and darkest edge-on', () => {
    expect(rollLight(0)).toBe(1);
    expect(rollLight(1)).toBeCloseTo(0.57, 6);
    let prev = 1;
    for (let m = 0.01; m <= 1; m += 0.01) {
      expect(rollLight(m)).toBeLessThan(prev);
      prev = rollLight(m);
    }
  });
});
