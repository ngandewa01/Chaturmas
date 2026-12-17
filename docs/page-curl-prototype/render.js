const fs = require('fs');
const CanvasKitInit = require('canvaskit-wasm');
(async () => {
  const CK = await CanvasKitInit({ locateFile: (f) => __dirname + '/node_modules/canvaskit-wasm/bin/' + f });
  const A = CK.MakeImageFromEncoded(fs.readFileSync('pageA.png'));
  const B = CK.MakeImageFromEncoded(fs.readFileSync('pageB.png'));
  const W = A.width(), H = A.height();
  const effect = CK.RuntimeEffect.Make(fs.readFileSync('curl.sksl', 'utf8'), (e) => console.log('SKSL ERROR', e));
  if (!effect) process.exit(1);
  const mk = (img) => img.makeShaderOptions(CK.TileMode.Clamp, CK.TileMode.Clamp, CK.FilterMode.Linear, CK.MipmapMode.None);
  const R = 70; // device px at 2x
  const cases = [['0', 0.85, 0.93, 0.55, 1], ['1', 0.7, 0.85, 0.5, 1], ['2', 0.5, 0.78, 0.38, 1], ['3', 0.5, 0.5, 0.0, 0], ['4', 0.4, 0.2, -0.4, 1]];
  const t0 = Date.now(); let frames = 0;
  for (const [name, fx, fy, a, lift] of cases) {
    const surface = CK.MakeSurface(W, H);
    const canvas = surface.getCanvas();
    canvas.clear(CK.Color(240, 232, 220, 1));
    const n = [Math.cos(a), Math.sin(a)];
    const f = [fx * W, fy * H];
    const m = [f[0] - n[0] * R / 2, f[1] - n[1] * R / 2];
    const shader = effect.makeShaderWithChildren([W, H, m[0], m[1], n[0], n[1], R, 0.98, 0.95, 0.88, lift], [mk(A), mk(B)]);
    const paint = new CK.Paint(); paint.setShader(shader);
    canvas.drawRect(CK.XYWHRect(0, 0, W, H), paint);
    const bytes = surface.makeImageSnapshot().encodeToBytes();
    fs.writeFileSync(`out${name}.png`, Buffer.from(bytes));
    frames++;
  }
  console.log('rendered', frames, 'frames in', Date.now() - t0, 'ms (software, includes encode)');
})();
