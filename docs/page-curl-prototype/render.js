/**
 * Offline prototype of the page curl. Renders sample frames with the app's own shader and geometry
 * (src/components/curlShader.ts and curlGeometry.ts, loaded directly, so there is nothing to keep in step)
 * through CanvasKit, Skia's WebAssembly build, which compiles the same SkSL as the app's Skia.
 *
 *   node docs/page-curl-prototype/render.js [options]
 *
 *   --out <dir>           where to write the frames (default: this folder)
 *   --ref-corner <file>   a reference screenshot of a corner lift (1440 x 3168): rendered side by side
 *   --ref-middle <file>   a reference screenshot of a middle grab
 *   --only <what>         frames, sequence or compare (default: all three)
 *   --finger <pose=x,y>   move a sample pose's finger (page fractions), e.g. --finger middle=0.3,0.47
 *   --set <NAME=value>    try another value for one of curlGeometry's constants, e.g. --set ROLL_MAX=0.18
 *   --font <file>         a Latin serif font for the Kindle-like pages (default: Georgia, Times or DejaVu Serif)
 *   --scale <f>           size of the sample frames relative to 1440 x 3168 (default 0.5)
 *
 * Writes frames.png and frames-app.png (the four sample poses on Kindle-like and app-like pages) and
 * sequence.png (a corner drag, the same drag taken at different heights, and a turn completing, to show that
 * the shape never jumps). With references it also writes compare/compare.png and the full-size frames it was
 * made from; compare/ is git-ignored because it holds the screenshots. Rendering is in software on the CPU:
 * it shows the shape and the look, not the speed on a phone.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const ts = require(path.join(ROOT, 'node_modules/typescript'));
const CanvasKitInit = require(path.join(ROOT, 'node_modules/canvaskit-wasm'));

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
}
function args(name) {
  return process.argv.flatMap((a, i) => (a === name && process.argv[i + 1] ? [process.argv[i + 1]] : []));
}

/** Loads one of the app's TypeScript modules as plain JavaScript, with constants overridden by --set. */
function loadTs(rel) {
  let src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const set of args('--set')) {
    const [name, value] = set.split('=');
    const re = new RegExp(`(export const ${name} = )[^;]+;`);
    if (re.test(src)) src = src.replace(re, `$1${Number(value)};`);
  }
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', js)(mod, mod.exports, require);
  return mod.exports;
}

const geo = loadTs('src/components/curlGeometry.ts');
const { CURL_SKSL } = loadTs('src/components/curlShader.ts');

const firstFile = (...files) => files.find((f) => f && fs.existsSync(f));
const SERIF = firstFile(arg('--font'), 'C:/Windows/Fonts/georgia.ttf', '/System/Library/Fonts/Supplemental/Georgia.ttf', 'C:/Windows/Fonts/times.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf');
const SANS = firstFile('C:/Windows/Fonts/segoeui.ttf', '/System/Library/Fonts/Supplemental/Arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', SERIF);
const DEVA_SERIF = path.join(ROOT, 'node_modules/@expo-google-fonts/noto-serif-devanagari/400Regular/NotoSerifDevanagari_400Regular.ttf');
const DEVA_SANS = path.join(ROOT, 'node_modules/@expo-google-fonts/noto-sans-devanagari/400Regular/NotoSansDevanagari_400Regular.ttf');

// Public-domain text (Jane Austen, Pride and Prejudice) for the Kindle-like pages.
const TEXT_A = [
  'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
  'However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters.',
  '\u201cMy dear Mr. Bennet,\u201d said his lady to him one day, \u201chave you heard that Netherfield Park is let at last?\u201d',
  'Mr. Bennet replied that he had not.',
  '\u201cBut it is,\u201d returned she; \u201cfor Mrs. Long has just been here, and she told me all about it.\u201d',
  'Mr. Bennet made no answer.',
  '\u201cDo you not want to know who has taken it?\u201d cried his wife impatiently.',
];
const TEXT_B = [
  '\u201cYou want to tell me, and I have no objection to hearing it.\u201d',
  'This was invitation enough.',
  '\u201cWhy, my dear, you must know, Mrs. Long says that Netherfield is taken by a young man of large fortune from the north of England; that he came down on Monday in a chaise and four to see the place, and was so much delighted with it, that he agreed with Mr. Morris immediately; that he is to take possession before Michaelmas, and some of his servants are to be in the house by the end of next week.\u201d',
  '\u201cWhat is his name?\u201d',
  '\u201cBingley.\u201d',
  '\u201cIs he married or single?\u201d',
];
// The app's placeholder wording (no book text exists yet, and none may be invented).
const DEVA = 'येथे परवानगी मिळालेला मूळ मजकूर दाखवला जाईल. सध्या हा केवळ नमुना आहे; कोणताही धार्मिक मजकूर अद्याप जोडलेला नाही.';
const DEVA_NOTE = 'मजकूर लवकरच — परवानगीनंतर जोडला जाईल';

/**
 * The four sample poses, as (held point, finger) in fractions of the page. The corner and middle fingers are
 * where the reference screenshots put the page's corner and the fore-edge's middle.
 */
const POSES = [
  { name: 'bottom corner', P: [1, 1], F: [0.226, 0.824] },
  { name: 'top corner', P: [1, 0], F: [0.226, 0.176] },
  { name: 'middle', P: [1, 0.5], F: [0.311, 0.472] },
  { name: 'leaning finger', P: [1, 0.5], F: [0.36, 0.64] },
];
for (const f of args('--finger')) {
  const [name, xy] = f.split('=');
  const pose = POSES.find((p) => p.name.replace(/ /g, '-') === name || p.name === name);
  if (pose) pose.F = xy.split(',').map(Number);
}

(async () => {
  const CK = await CanvasKitInit({ locateFile: (f) => path.join(ROOT, 'node_modules/canvaskit-wasm/bin', f) });
  const fonts = [SERIF, SANS, DEVA_SERIF, DEVA_SANS].map((f) => fs.readFileSync(f));
  const fontMgr = CK.FontMgr.FromData(...fonts);
  const family = (i) => fontMgr.getFamilyName(i);
  const [serif, sans, devaSerif, devaSans] = [0, 1, 2, 3].map(family);
  const errors = [];
  const effect = CK.RuntimeEffect.Make(CURL_SKSL, (e) => errors.push(e));
  if (!effect) {
    console.error('SkSL did not compile:\n' + errors.join('\n'));
    process.exit(1);
  }
  const outDir = path.resolve(arg('--out', __dirname));
  fs.mkdirSync(outDir, { recursive: true });

  const color = (hex, a = 1) => CK.Color(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), a);

  function paragraph(text, families, size, ink, width, { align = CK.TextAlign.Justify, height = 1.7, indent = true } = {}) {
    const style = new CK.ParagraphStyle({ textStyle: { color: ink, fontFamilies: families, fontSize: size, heightMultiplier: height }, textAlign: align });
    const b = CK.ParagraphBuilder.Make(style, fontMgr);
    b.addText((indent ? '\u2003\u2003' : '') + text);
    const p = b.build();
    p.layout(width);
    b.delete();
    return p;
  }

  /** A Kindle-like page: white, black serif text, location and percentage at the foot. */
  function kindlePage(W, H, texts, foot) {
    const surface = CK.MakeSurface(W, H);
    const c = surface.getCanvas();
    c.clear(CK.WHITE);
    const sx = W / 1440;
    let y = 300 * sx;
    for (const t of texts) {
      const p = paragraph(t, [serif], 60 * sx, color('#111111'), W - 405 * sx);
      if (y + p.getHeight() > H - 260 * sx) {
        p.delete();
        break;
      }
      c.drawParagraph(p, 200 * sx, y);
      y += p.getHeight();
      p.delete();
    }
    const left = paragraph(foot[0], [sans], 40 * sx, color('#808080'), 800 * sx, { align: CK.TextAlign.Left, indent: false, height: 1.2 });
    c.drawParagraph(left, 200 * sx, H - 150 * sx);
    const right = paragraph(foot[1], [sans], 40 * sx, color('#808080'), 400 * sx, { align: CK.TextAlign.Right, indent: false, height: 1.2 });
    c.drawParagraph(right, W - 600 * sx, H - 150 * sx);
    left.delete();
    right.delete();
    const img = surface.makeImageSnapshot();
    surface.delete();
    return img;
  }

  /** An app-like page: cream paper, running head, Devanagari placeholder text, page number. */
  function appPage(W, H, number) {
    const surface = CK.MakeSurface(W, H);
    const c = surface.getCanvas();
    c.clear(color('#FBF4E4'));
    const sx = W / 1440;
    const head = paragraph('संपूर्ण चातुर्मास', [devaSans], 40 * sx, color('#6E6255'), W - 300 * sx, { align: CK.TextAlign.Center, indent: false, height: 1.4 });
    c.drawParagraph(head, 150 * sx, 120 * sx);
    head.delete();
    const rule = new CK.Paint();
    rule.setColor(color('#6E6255', 0.4));
    c.drawRect(CK.XYWHRect(150 * sx, 200 * sx, W - 300 * sx, Math.max(1, 2 * sx)), rule);
    let y = 260 * sx;
    for (let i = 0; i < 6; i++) {
      const p = paragraph(DEVA, [devaSerif], 56 * sx, color('#2E2721'), W - 330 * sx, { height: 1.85 });
      c.drawParagraph(p, 180 * sx, y);
      y += p.getHeight() + 30 * sx;
      p.delete();
    }
    const note = paragraph(DEVA_NOTE, [devaSans], 40 * sx, color('#6E6255'), W - 330 * sx, { indent: false, align: CK.TextAlign.Left });
    c.drawParagraph(note, 180 * sx, y);
    note.delete();
    const num = paragraph(`— ${number} —`, [devaSans], 40 * sx, color('#6E6255'), W, { align: CK.TextAlign.Center, indent: false });
    c.drawParagraph(num, 0, H - 140 * sx);
    num.delete();
    const img = surface.makeImageSnapshot();
    surface.delete();
    return img;
  }

  const shaderOf = (img) => img.makeShaderOptions(CK.TileMode.Decal, CK.TileMode.Decal, CK.FilterMode.Linear, CK.MipmapMode.None);

  /** One frame: the curl for a held point and finger (page fractions) over two page images. */
  function frame(front, under, paper, P, F) {
    const W = front.width();
    const H = front.height();
    const pose = geo.curlPose(P[0] * W, P[1] * H, F[0] * W, F[1] * H, W, H);
    const surface = CK.MakeSurface(W, H);
    const c = surface.getCanvas();
    c.clear(CK.TRANSPARENT);
    // page, area (here the same: no stacked edges), px (one pixel), O, n, r, paper; see curlShader.ts
    const uniforms = [W, H, W, H, 1, pose.ox, pose.oy, pose.nx, pose.ny, pose.ok ? pose.r : 0, ...paper];
    const fs1 = shaderOf(front);
    const fs2 = shaderOf(under);
    const shader = effect.makeShaderWithChildren(uniforms, [fs1, fs2]);
    const paint = new CK.Paint();
    paint.setShader(shader);
    c.drawRect(CK.XYWHRect(0, 0, W, H), paint);
    const img = surface.makeImageSnapshot();
    paint.delete();
    shader.delete();
    fs1.delete();
    fs2.delete();
    surface.delete();
    // How far the held point lands from the finger (it should be under it).
    const g = geo.curlPoint(pose, P[0] * W, P[1] * H);
    return { img, pose, miss: Math.hypot(g.x - F[0] * W, g.y - F[1] * H) };
  }

  /** Lays images out in a grid with captions; a cell's `mark` is the finger (page fractions), drawn as a ring. */
  function sheet(file, cells, cols, cellW) {
    const cellH = Math.round((cellW * cells[0].img.height()) / cells[0].img.width());
    const capH = 44;
    const rows = Math.ceil(cells.length / cols);
    const surface = CK.MakeSurface(cols * (cellW + 16) + 16, rows * (cellH + capH + 16) + 16);
    const c = surface.getCanvas();
    c.clear(color('#D9D4CC'));
    const ring = new CK.Paint();
    ring.setStyle(CK.PaintStyle.Stroke);
    ring.setStrokeWidth(3);
    ring.setColor(color('#E0305A', 0.8));
    ring.setAntiAlias(true);
    cells.forEach((cell, i) => {
      const x = 16 + (i % cols) * (cellW + 16);
      const y = 16 + Math.floor(i / cols) * (cellH + capH + 16);
      const cap = paragraph(cell.caption, [sans], 22, color('#222222'), cellW, { align: CK.TextAlign.Left, indent: false, height: 1.1 });
      c.drawParagraph(cap, x, y);
      cap.delete();
      const bg = new CK.Paint();
      bg.setColor(color('#9A948A'));
      c.drawRect(CK.XYWHRect(x, y + capH, cellW, cellH), bg);
      bg.delete();
      const src = CK.XYWHRect(0, 0, cell.img.width(), cell.img.height());
      c.drawImageRectOptions(cell.img, src, CK.XYWHRect(x, y + capH, cellW, cellH), CK.FilterMode.Linear, CK.MipmapMode.None, null);
      if (cell.mark) c.drawCircle(x + cell.mark[0] * cellW, y + capH + cell.mark[1] * cellH, 14, ring);
    });
    fs.writeFileSync(file, surface.makeImageSnapshot().encodeToBytes());
    surface.delete();
    console.log('wrote', path.relative(ROOT, file));
  }

  const only = arg('--only', 'all');
  const want = (what) => only === 'all' || only === what;
  const scale = Number(arg('--scale', '0.5'));
  const W = Math.round(1440 * scale);
  const H = Math.round(3168 * scale);
  const white = [1, 1, 1];
  const cream = [0xfb / 255, 0xf4 / 255, 0xe4 / 255];
  const kA = kindlePage(W, H, TEXT_A, ['Location 282 of 7183', '40%']);
  const kB = kindlePage(W, H, TEXT_B, ['Location 290 of 7183', '41%']);

  if (want('frames')) {
    // The app's page is a phone's reading area: narrower in proportion than the Kindle screenshots.
    const aA = appPage(Math.round(1440 * scale), Math.round(2560 * scale), '१');
    const aB = appPage(Math.round(1440 * scale), Math.round(2560 * scale), '२');
    const t0 = Date.now();
    const cells = [];
    for (const pose of POSES) {
      const f = frame(kA, kB, white, pose.P, pose.F);
      cells.push({ img: f.img, caption: `${pose.name} (held point lands ${f.miss.toFixed(1)} px from the finger)`, mark: pose.F });
    }
    const appCells = [];
    for (const pose of POSES) {
      const f = frame(aA, aB, cream, pose.P, pose.F);
      appCells.push({ img: f.img, caption: `${pose.name}, app page`, mark: pose.F });
    }
    console.log(`rendered ${cells.length + appCells.length} frames in ${Date.now() - t0} ms (software)`);
    sheet(path.join(outDir, 'frames.png'), cells, 4, 300);
    sheet(path.join(outDir, 'frames-app.png'), appCells, 4, 300);
  }

  // Three rows: a corner lift carried across the page; the same drag started at heights from the top corner
  // to the bottom one (the held point comes from grabPoint and heldPoint, as in the app); and a turn
  // completing, carried on to turnedPoint so the curl leaves over the edge.
  if (want('sequence')) {
    const seq = [];
    for (let i = 0; i < 6; i++) {
      const q = i / 5;
      const F = [0.95 - 0.85 * q, 0.97 - 0.15 * Math.sin(Math.PI * q)];
      const f = frame(kA, kB, white, [1, 1], F);
      seq.push({ img: f.img, caption: `drag ${i + 1}`, mark: F });
    }
    for (const y of [0.03, 0.2, 0.4, 0.6, 0.8, 0.97]) {
      const touch = [0.92 * W, y * H];
      const finger = [touch[0] - 0.6 * W, touch[1] + 0.03 * H];
      const P = geo.grabPoint(touch[0], touch[1], W, H);
      const held = geo.heldPoint(P.x, P.y, touch[0], touch[1], finger[0], finger[1], W);
      const f = frame(kA, kB, white, [P.x / W, P.y / H], [held.x / W, held.y / H]);
      seq.push({ img: f.img, caption: `taken at ${Math.round(y * 100)}%`, mark: [finger[0] / W, finger[1] / H] });
    }
    const end = geo.turnedPoint(1, 1, 1);
    for (const q of [0, 0.08, 0.16, 0.26, 0.4, 0.6]) {
      const F = [0.3 + (end.x - 0.3) * q, 0.85 + (end.y - 0.85) * q];
      const f = frame(kA, kB, white, [1, 1], F);
      seq.push({ img: f.img, caption: `turning ${Math.round(q * 100)}%` });
    }
    sheet(path.join(outDir, 'sequence.png'), seq, 6, 200);
  }

  // Side by side with the reference screenshots, at their size. These hold the screenshots, so they go in
  // compare/, which git ignores.
  const refs = [
    ['--ref-corner', POSES[0]],
    ['--ref-middle', POSES[2]],
  ].filter(([flag]) => arg(flag));
  if (refs.length && want('compare')) {
    const cmpDir = path.join(outDir, 'compare');
    fs.mkdirSync(cmpDir, { recursive: true });
    const fullA = kindlePage(1440, 3168, TEXT_A, ['Location 282 of 7183', '40%']);
    const fullB = kindlePage(1440, 3168, TEXT_B, ['Location 290 of 7183', '41%']);
    const pairs = [];
    for (const [flag, pose] of refs) {
      const ref = CK.MakeImageFromEncoded(fs.readFileSync(arg(flag)));
      const f = frame(fullA, fullB, white, pose.P, pose.F);
      fs.writeFileSync(path.join(cmpDir, `full-${pose.name.replace(/ /g, '-')}.png`), f.img.encodeToBytes());
      pairs.push({ img: ref, caption: `reference: ${pose.name}` }, { img: f.img, caption: `prototype: ${pose.name}`, mark: pose.F });
    }
    sheet(path.join(cmpDir, 'compare.png'), pairs, pairs.length, 420);
  }
})();
