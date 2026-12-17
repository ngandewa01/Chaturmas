/**
 * @jest-environment node
 */
import type { CanvasKit, Image, RuntimeEffect } from 'canvaskit-wasm';
import { CURL_SKSL } from '@/components/curlShader';
import { BACK_INK, curlLayers, curlPose, rollLight, turnedPoint, type CurlHit, type CurlPose } from '@/components/curlGeometry';

// The app's shader, compiled and run by CanvasKit: Skia built for WebAssembly, with the same SkSL compiler as
// the app's Skia (react-native-skia ships it for the web). This checks the shader's arithmetic against
// curlGeometry's on the CPU; it says nothing about speed on a phone.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const CanvasKitInit = require('canvaskit-wasm') as () => Promise<CanvasKit>;

// Expo's test setup installs some web globals lazily, loading their code on first use. In this plain Node
// environment they would first be read later (by CanvasKit's loader, and by Jest tidying the globals away at
// the end), when Jest no longer lets modules load, so read them all now.
for (const name of Object.getOwnPropertyNames(globalThis)) {
  if (Object.getOwnPropertyDescriptor(globalThis, name)?.get) {
    try {
      void (globalThis as Record<string, unknown>)[name];
    } catch {
      // not needed here
    }
  }
}

const W = 160;
const H = 240;

type RGB = readonly [number, number, number];

let CK: CanvasKit;
let effect: RuntimeEffect;
let front: Image;
let under: Image;
const errors: string[] = [];

/** A W x H texture whose every pixel holds its own colour (opaque: the paper fills the page area). */
function texture(fill: (x: number, y: number) => RGB) {
  const px = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const [r, g, b] = fill(x + 0.5, y + 0.5);
      px[i] = Math.round(r * 255);
      px[i + 1] = Math.round(g * 255);
      px[i + 2] = Math.round(b * 255);
      px[i + 3] = 255;
    }
  }
  const info = { width: W, height: H, alphaType: CK.AlphaType.Premul, colorType: CK.ColorType.RGBA_8888, colorSpace: CK.ColorSpace.SRGB };
  const image = CK.MakeImage(info, px, W * 4);
  if (!image) throw new Error('could not make a texture');
  return image;
}

/**
 * Draws the curl for a pose over two textures, as SkiaCurl does: the page area is W x H and the paper fills it
 * (the page is flat), and the canvas reaches `bleed` past it on every side. The paper colour, for the back of the
 * page, is black unless given. Returns the RGBA pixels and a lookup by page-area coordinates.
 */
function render(c: CurlPose, { bleed = 0, textures = [front, under], paperColor = [0, 0, 0] as RGB } = {}) {
  const SW = W + 2 * bleed;
  const SH = H + 2 * bleed;
  const surface = CK.MakeSurface(SW, SH);
  if (!surface) throw new Error('could not make a surface');
  const canvas = surface.getCanvas();
  canvas.clear(CK.TRANSPARENT);
  canvas.translate(bleed, bleed);
  const sample = (img: Image) => img.makeShaderOptions(CK.TileMode.Decal, CK.TileMode.Decal, CK.FilterMode.Linear, CK.MipmapMode.None);
  const children = textures.map(sample);
  // page, area, px, O, n, r, paper colour: as SkiaCurl passes them.
  const shader = effect.makeShaderWithChildren([W, H, W, H, 1, c.ox, c.oy, c.nx, c.ny, c.ok ? c.r : 0, ...paperColor], children);
  const paint = new CK.Paint();
  paint.setShader(shader);
  canvas.drawRect(CK.XYWHRect(-bleed, -bleed, SW, SH), paint);
  const snap = surface.makeImageSnapshot();
  const pixels = snap.readPixels(0, 0, { width: SW, height: SH, alphaType: CK.AlphaType.Premul, colorType: CK.ColorType.RGBA_8888, colorSpace: CK.ColorSpace.SRGB });
  [snap, paint, shader, ...children].forEach((o) => o.delete());
  surface.delete();
  if (!pixels) throw new Error('could not read the pixels');
  const px = pixels as Uint8Array;
  /** The pixel whose top-left is at (x, y) in page-area coordinates. */
  const pixel = (x: number, y: number) => {
    const i = ((y + bleed) * SW + (x + bleed)) * 4;
    return { r: px[i], g: px[i + 1], b: px[i + 2], a: px[i + 3] };
  };
  return Object.assign(px, { pixel });
}

/** Which page a pixel shows, and which point of it: the page being turned has blue full, the one underneath red. */
function decode({ r, g, b }: { r: number; g: number; b: number }) {
  return b >= r ? { page: 'front', x: (r / b) * W, y: (g / b) * H } : { page: 'under', x: (b / r) * W, y: (g / r) * H };
}

beforeAll(async () => {
  CK = await CanvasKitInit(); // in Node it finds its .wasm next to its own script
  const made = CK.RuntimeEffect.Make(CURL_SKSL, (e) => errors.push(e));
  if (!made) throw new Error(`the curl shader did not compile:\n${errors.join('\n')}`);
  effect = made;
  // The page being turned holds its own coordinates with blue full, (x / W, y / H, 1); the page underneath holds
  // them the other way round with red full, (1, y / H, x / W). Light, shadow and the paper colour (black here)
  // scale a pixel's channels alike, so its colour tells which page it shows, and which point of it.
  front = texture((x, y) => [x / W, y / H, 1]);
  under = texture((x, y) => [1, y / H, x / W]);
}, 60000);

afterAll(() => {
  front?.delete();
  under?.delete();
});

const POSES = [
  { name: 'bottom corner', P: [1, 1], F: [0.226, 0.824] },
  { name: 'top corner', P: [1, 0], F: [0.226, 0.176] },
  { name: 'middle', P: [1, 0.5], F: [0.311, 0.472] },
  { name: 'leaning finger', P: [1, 0.5], F: [0.36, 0.64] },
  { name: 'small corner lift', P: [1, 1], F: [0.8, 0.85] },
  { name: 'held a third of the way down', P: [1, 0.35], F: [0.55, 0.4] },
] as const;

const poseOf = (pose: (typeof POSES)[number]) => curlPose(pose.P[0] * W, pose.P[1] * H, pose.F[0] * W, pose.F[1] * H, W, H);
const top = (c: CurlPose, x: number, y: number) => curlLayers(c, x, y, W, H)[0];
const insetFrom = (h: CurlHit) => Math.min(h.px, h.py, W - h.px, H - h.py);
const past = (c: CurlPose, x: number, y: number) => (x - c.ox) * c.nx + (y - c.oy) * c.ny; // distance past the fold

/**
 * The pixels of a W x H page well inside one layer, with the layer curlGeometry puts on top: those whose
 * neighbours a few pixels away show the same layer, whose page point is well inside the paper, and that are not
 * where the roll turns edge-on.
 */
function* clearPixels(c: CurlPose) {
  for (let y = 1; y < H - 1; y += 2) {
    for (let x = 1; x < W - 1; x += 2) {
      const sx = x + 0.5;
      const sy = y + 0.5;
      const hit = top(c, sx, sy);
      const near = [[3, 0], [-3, 0], [0, 3], [0, -3]].map(([dx, dy]) => top(c, sx + dx, sy + dy).kind);
      if (near.some((k) => k !== hit.kind)) continue;
      const v = past(c, sx, sy);
      const onRoll = hit.kind === 'back' || hit.kind === 'inside';
      if (onRoll && (v > 0.85 * c.r || insetFrom(hit) < 8)) continue;
      if ((hit.kind === 'flap' || hit.kind === 'page') && insetFrom(hit) < 3) continue;
      yield { x, y, sx, sy, v, hit };
    }
  }
}

// The shader's shadows, as its comments give them: beside a paper edge, and on the page underneath past the roll.
const boxDist = (qx: number, qy: number) => {
  const dx = Math.abs(qx - W / 2) - W / 2;
  const dy = Math.abs(qy - H / 2) - H / 2;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
};
/** The shader's distance on screen from a paper point on the roll to the paper's edge (rollEdge). */
const rollEdge = (qx: number, qy: number, g: number, c: CurlPose) => {
  const dx = Math.abs(qx - W / 2) - W / 2;
  const dy = Math.abs(qy - H / 2) - H / 2;
  const [sx, sy] = [Math.sign(qx - W / 2), Math.sign(qy - H / 2)];
  const [ox, oy] = [Math.max(dx, 0), Math.max(dy, 0)];
  const lo = Math.hypot(ox, oy);
  const [wx, wy] = lo > 0 ? [(sx * ox) / lo, (sy * oy) / lo] : dx > dy ? [sx, 0] : [0, sy];
  const a = (wx * c.nx + wy * c.ny) / g;
  const b = -wx * c.ny + wy * c.nx;
  return boxDist(qx, qy) / Math.max(Math.hypot(a, b), 1);
};
const edgeShadow = (gap: number, r: number) => 0.09 * Math.pow(1 - Math.min(1, Math.max(0, gap / (0.17 * r))), 1.3);
const rollShadow = (v: number, r: number) => 0.12 * Math.exp(-(v - r) / (0.235 * r));

describe('the curl shader', () => {
  it('compiles', () => {
    expect(errors).toEqual([]);
    expect(effect).toBeTruthy();
  });

  it('draws a flat page unchanged', () => {
    const px = render(curlPose(W, H, W, H, W, H));
    for (const [x, y] of [[10, 10], [80, 120], [150, 230]]) {
      const i = (y * W + x) * 4;
      expect(Math.abs(px[i] - Math.round(((x + 0.5) / W) * 255))).toBeLessThanOrEqual(1);
      expect(Math.abs(px[i + 1] - Math.round(((y + 0.5) / H) * 255))).toBeLessThanOrEqual(1);
      expect(px[i + 2]).toBe(255);
    }
  });

  it('shows, at every pixel, the page and the page point that curlGeometry says are on top', () => {
    const seen: Record<string, number> = { flap: 0, back: 0, inside: 0, page: 0, next: 0 };
    for (const pose of POSES) {
      const c = poseOf(pose);
      expect(c.ok).toBe(true);
      const img = render(c);
      for (const { x, y, sx, sy, hit } of clearPixels(c)) {
        const px = img.pixel(x, y);
        seen[hit.kind]++;
        expect(px.a).toBe(255); // the page area is always covered
        expect(Math.max(px.r, px.b)).toBeGreaterThan(60);
        // The page underneath shows its own point; the turned page, wherever it is, the point curlGeometry says.
        const want =
          hit.kind === 'next' ? { page: 'under', x: sx, y: sy } : hit.kind === 'page' ? { page: 'front', x: sx, y: sy } : { page: 'front', x: hit.px, y: hit.py };
        const shown = decode(px);
        if (shown.page !== want.page || Math.hypot(shown.x - want.x, shown.y - want.y) > 2.5) {
          throw new Error(
            `${pose.name}: pixel (${x}, ${y}) is ${hit.kind}, ${want.page} page at (${want.x.toFixed(1)}, ${want.y.toFixed(1)}), but shows the ${shown.page} page at (${shown.x.toFixed(1)}, ${shown.y.toFixed(1)})`,
          );
        }
      }
    }
    // Every layer was checked, many times.
    for (const kind of Object.keys(seen)) expect(seen[kind]).toBeGreaterThan(50);
  });

  it('shows the back of the paper faintly on the paper colour, lights the roll softly and shades the pages', () => {
    const INK: RGB = [0.2, 0.4, 0.6]; // the print, filling the page being turned
    const BELOW: RGB = [0.5, 0.5, 0.5]; // the page underneath
    const PAPER: RGB = [0.95, 0.9, 0.8];
    const f = texture(() => INK);
    const u = texture(() => BELOW);
    const back = INK.map((k, i) => PAPER[i] + (k - PAPER[i]) * BACK_INK); // the print seen through the paper
    const seen: Record<string, number> = { flap: 0, back: 0, inside: 0, page: 0, next: 0 };
    for (const pose of POSES) {
      const c = poseOf(pose);
      const img = render(c, { textures: [f, u], paperColor: PAPER });
      for (const { x, y, sx, sy, v, hit } of clearPixels(c)) {
        const t = Math.min(v / c.r, 1);
        const lit = rollLight(t * t);
        let want: number[];
        if (hit.kind === 'flap') want = back;
        else if (hit.kind === 'back') want = back.map((k) => k * lit);
        else if (hit.kind === 'inside') {
          // Inside the roll, shaded where the paper's edge arches over it (as the shader works it out).
          const g = Math.max(Math.sqrt(1 - t * t), 0.2);
          const reach = c.r * (Math.PI - Math.asin(t)) - v;
          const s = edgeShadow(rollEdge(sx + c.nx * reach, sy + c.ny * reach, g, c), c.r);
          want = INK.map((k) => k * lit * (1 - s));
        } else if (hit.kind === 'page') {
          // The flat page, shaded beside the flap's edge.
          const reach = Math.PI * c.r - 2 * v;
          want = INK.map((k) => k * (1 - edgeShadow(boxDist(sx + c.nx * reach, sy + c.ny * reach), c.r)));
        } else {
          if (v < c.r + 1) continue; // in the roll's band the edge's shadow also falls here; checked above
          want = BELOW.map((k) => k * (1 - rollShadow(v, c.r)));
        }
        const px = img.pixel(x, y);
        const got = [px.r, px.g, px.b];
        if (got.some((k, i) => Math.abs(k - want[i] * 255) > 2)) {
          throw new Error(`${pose.name}: ${hit.kind} pixel (${x}, ${y}) is ${got.join(', ')} but should be ${want.map((k) => (k * 255).toFixed(1)).join(', ')}`);
        }
        seen[hit.kind]++;
      }
    }
    f.delete();
    u.delete();
    for (const kind of Object.keys(seen)) expect(seen[kind]).toBeGreaterThan(30);
  });

  it('draws only the paper past the page area, with no shadow there, and leaves the page alone once it has turned', () => {
    const BLEED = 24;
    const turned = turnedPoint(W, H, W);
    const corner = curlPose(W, H, 0.45 * W, 0.93 * H, W, H); // a corner lift whose roll crosses the bottom edge
    const late = curlPose(W, H, W - 300, H, W, H); // late in a turn: the roll has just gone over the left edge
    const done = curlPose(W, H, turned.x, turned.y, W, H); // the end of a turn, and the start of a turn back
    expect(late.ox + late.r).toBeLessThan(0);
    expect(late.ox + late.r).toBeGreaterThan(-BLEED);
    let outside = 0;
    let paperOutside = 0;
    let shaded = 0;
    const named = [
      ['corner', corner],
      ['late', late],
      ['done', done],
    ] as const;
    for (const [name, c] of named) {
      expect(c.ok).toBe(true);
      const img = render(c, { bleed: BLEED });
      for (let y = -BLEED; y < H + BLEED; y++) {
        for (let x = -BLEED; x < W + BLEED; x++) {
          const sx = x + 0.5;
          const sy = y + 0.5;
          const kinds = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dy]) => curlLayers(c, sx + dx, sy + dy, W, H)[0].kind);
          if (kinds.some((k) => k !== kinds[0])) continue;
          const paperOnTop = kinds[0] === 'flap' || kinds[0] === 'back' || kinds[0] === 'inside';
          const inArea = x >= 1 && y >= 1 && x < W - 1 && y < H - 1;
          const offArea = x < -1 || y < -1 || x >= W + 1 || y >= H + 1;
          const px = img.pixel(x, y);
          const v = past(c, sx, sy);
          if (offArea) {
            // In the roll's band the paper is seen edge-on, so a corner of it can show as a sliver finer than the
            // samples above (a rolled corner pokes out past the top edge here, rightly): leave the band out.
            if (!paperOnTop && v >= 0 && v < c.r + 1) continue;
            // Past the page area: the paper where it is, otherwise nothing at all (no shadow on the screen).
            if (px.a !== (paperOnTop ? 255 : 0)) {
              throw new Error(`${name}: pixel (${x}, ${y}) past the page area, ${kinds[0]}, has alpha ${px.a}`);
            }
            outside++;
            if (paperOnTop) paperOutside++;
          } else if (inArea && kinds[0] === 'next') {
            // The page underneath, in the roll's shadow, which fades with the distance beyond it.
            if (v < c.r + 1) continue;
            expect(px.a).toBe(255);
            expect(decode(px).page).toBe('under');
            expect(Math.abs(px.r - (1 - rollShadow(v, c.r)) * 255)).toBeLessThanOrEqual(2);
            shaded++;
          }
        }
      }
    }
    expect(outside).toBeGreaterThan(1000);
    expect(paperOutside).toBeGreaterThan(200);
    expect(shaded).toBeGreaterThan(1000);
    // Once turned, the page underneath shows as it is everywhere: no paper and no visible shadow left on it.
    const end = render(done);
    for (let y = 0; y < H; y += 3) {
      for (let x = 0; x < W; x += 3) {
        const px = end.pixel(x, y);
        const shown = decode(px);
        expect(px.a).toBe(255);
        expect(px.r).toBeGreaterThanOrEqual(254);
        expect(shown.page).toBe('under');
        expect(Math.hypot(shown.x - (x + 0.5), shown.y - (y + 0.5))).toBeLessThan(1.5);
      }
    }
  });
});
