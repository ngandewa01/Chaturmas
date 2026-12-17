/**
 * @jest-environment node
 */
import type { CanvasKit, Image, RuntimeEffect } from 'canvaskit-wasm';
import { CURL_SKSL } from '@/components/curlShader';
import { curlLayers, curlPose, type CurlHit, type CurlPose } from '@/components/curlGeometry';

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

let CK: CanvasKit;
let effect: RuntimeEffect;
let front: Image;
let under: Image;
const errors: string[] = [];

/** A W x H texture whose every pixel holds its own colour: opaque on the paper (pw x ph), clear around it. */
function texture(fill: (x: number, y: number) => [number, number, number], pw = W, ph = H) {
  const px = new Uint8Array(W * H * 4);
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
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
 * Draws the curl for a pose over two textures, with black paper, as SkiaCurl does: the page area is W x H, the
 * paper `paper` within it, and the canvas reaches `bleed` past the area on every side. Returns the RGBA
 * pixels and a lookup by page-area coordinates.
 */
function render(c: CurlPose, { paper = [W, H], bleed = 0, textures = [front, under] } = {}) {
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
  const shader = effect.makeShaderWithChildren([paper[0], paper[1], W, H, 1, c.ox, c.oy, c.nx, c.ny, c.ok ? c.r : 0, 0, 0, 0], children);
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

beforeAll(async () => {
  CK = await CanvasKitInit(); // in Node it finds its .wasm next to its own script
  const made = CK.RuntimeEffect.Make(CURL_SKSL, (e) => errors.push(e));
  if (!made) throw new Error(`the curl shader did not compile:\n${errors.join('\n')}`);
  effect = made;
  // The page being turned holds its own coordinates (x / W, y / H, 1): any layer of it, lit, shaded or seen
  // through from the back, keeps the ratios, so a pixel tells which page point it shows. The page underneath
  // is black.
  front = texture((x, y) => [x / W, y / H, 1]);
  under = texture(() => [0, 0, 0]);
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

const top = (c: CurlPose, x: number, y: number) => curlLayers(c, x, y, W, H)[0];
const insetFrom = (h: CurlHit) => Math.min(h.px, h.py, W - h.px, H - h.py);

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

  it('shows, at every pixel, the layer and the page point that curlGeometry says are on top', () => {
    const seen: Record<string, number> = { flap: 0, back: 0, inside: 0, page: 0, next: 0 };
    for (const pose of POSES) {
      const c = curlPose(pose.P[0] * W, pose.P[1] * H, pose.F[0] * W, pose.F[1] * H, W, H);
      expect(c.ok).toBe(true);
      const px = render(c);
      for (let y = 1; y < H - 1; y += 2) {
        for (let x = 1; x < W - 1; x += 2) {
          const sx = x + 0.5;
          const sy = y + 0.5;
          const hit = top(c, sx, sy);
          // Away from edges, where pixels blend two layers: the same layer a few pixels round about, a page
          // point well inside the paper, and not where the roll turns edge-on.
          const near = [[3, 0], [-3, 0], [0, 3], [0, -3]].map(([dx, dy]) => top(c, sx + dx, sy + dy).kind);
          if (near.some((k) => k !== hit.kind)) continue;
          const v = (sx - c.ox) * c.nx + (sy - c.oy) * c.ny;
          const onRoll = hit.kind === 'back' || hit.kind === 'inside';
          if (onRoll && (v > 0.85 * c.r || insetFrom(hit) < 8)) continue;
          if ((hit.kind === 'flap' || hit.kind === 'page') && insetFrom(hit) < 3) continue;
          const i = (y * W + x) * 4;
          const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
          seen[hit.kind]++;
          if (hit.kind === 'next') {
            expect(b).toBeLessThan(8); // the page underneath, black
            continue;
          }
          // The page point this pixel shows, from its colour.
          expect(b).toBeGreaterThan(60);
          const u = (r / b) * W;
          const w = (g / b) * H;
          const want = hit.kind === 'page' ? { x: sx, y: sy } : { x: hit.px, y: hit.py };
          if (Math.hypot(u - want.x, w - want.y) > 2.5) {
            throw new Error(`${pose.name}: pixel (${x}, ${y}) is ${hit.kind} of (${want.x.toFixed(1)}, ${want.y.toFixed(1)}) but shows (${u.toFixed(1)}, ${w.toFixed(1)})`);
          }
        }
      }
    }
    // Every layer was checked, many times.
    for (const kind of Object.keys(seen)) expect(seen[kind]).toBeGreaterThan(50);
  });

  it('casts shadows on the stacked edges round the paper, and draws only the lifted paper past the page area', () => {
    // As in the app: the paper is 8 px short of the page area on the right and at the bottom (the stacked
    // edges, drawn under the canvas), the textures are clear there, and the canvas bleeds past the area.
    const EDGE = 8;
    const BLEED = 24;
    const [pw, ph] = [W - EDGE, H - EDGE];
    const f = texture((x, y) => [x / W, y / H, 1], pw, ph);
    const u = texture(() => [0, 0, 0], pw, ph);
    // A corner lift whose roll crosses the bottom edges, then a late turn whose roll is off the left edge.
    const poses = [curlPose(pw, ph, 0.45 * pw, 0.93 * ph, pw, ph), curlPose(pw, ph, -0.25 * pw, 0.97 * ph, pw, ph)];
    let onStack = 0;
    let outside = 0;
    for (const c of poses) {
      const img = render(c, { paper: [pw, ph], bleed: BLEED, textures: [f, u] });
      for (let y = -BLEED; y < H + BLEED; y++) {
        for (let x = -BLEED; x < W + BLEED; x++) {
          const sx = x + 0.5;
          const sy = y + 0.5;
          const kinds = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dy]) => curlLayers(c, sx + dx, sy + dy, pw, ph)[0].kind);
          if (kinds.some((k) => k !== kinds[0])) continue;
          const paperOnTop = kinds[0] === 'flap' || kinds[0] === 'back' || kinds[0] === 'inside';
          const inArea = x >= 1 && y >= 1 && x < W - 1 && y < H - 1;
          const offArea = x < -1 || y < -1 || x >= W + 1 || y >= H + 1;
          const { a } = img.pixel(x, y);
          if (offArea) {
            // Past the page area: the paper if it is there, otherwise nothing at all (no shadow on the screen).
            if (paperOnTop) expect(a).toBe(255);
            else expect(a).toBe(0);
            outside++;
          } else if (inArea && !paperOnTop && (sx > pw + 1 || sy > ph + 1)) {
            // On the stacked edges, beyond the roll: only the roll's shadow, as on the page next to it.
            const v = (sx - c.ox) * c.nx + (sy - c.oy) * c.ny;
            if (v < c.r + 1) continue;
            const s = 0.12 * Math.exp(-(v - c.r) / (0.235 * c.r));
            expect(Math.abs(a - s * 255)).toBeLessThanOrEqual(2);
            onStack++;
          }
        }
      }
    }
    f.delete();
    u.delete();
    expect(onStack).toBeGreaterThan(100);
    expect(outside).toBeGreaterThan(1000);
  });
});
