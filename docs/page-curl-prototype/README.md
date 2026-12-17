# Page curl prototype

An offline renderer for the reader's page curl. It runs the app's own shader (`src/components/curlShader.ts`)
and geometry (`src/components/curlGeometry.ts`), loaded directly, so there is no copy to keep in step. It runs
them through CanvasKit, Skia's WebAssembly build, which compiles the same SkSL as the app's Skia. Rendering is in
software on the CPU: the frames show the shape and the look, not the speed on a phone.

```
node docs/page-curl-prototype/render.js                 # frames.png, frames-app.png, sequence.png
node docs/page-curl-prototype/render.js --out <dir> \
     --ref-corner <corner.jpg> --ref-middle <middle.jpg>   # also <dir>/compare/: side by side with references
```

Other options: `--only frames|sequence|compare`; `--finger middle=0.3,0.47`, which moves a sample pose's finger
(in page fractions); `--set ROLL_MAX=0.18`, which tries another value for one of curlGeometry's constants;
`--font <file>` and `--scale <f>` (default 0.5 of 1440 x 3168). It needs `npm ci` first (canvaskit-wasm comes
with react-native-skia) and Node 18 or later.

| File | What it shows |
|---|---|
| `frames.png` | The four sample poses on Kindle-like pages (public-domain text): bottom corner, top corner, middle, leaning finger. Each caption gives how far the held point lands from the finger. The pink ring is the finger. |
| `frames-app.png` | The same poses on the app's pages (cream paper, Devanagari placeholder text). |
| `sequence.png` | Row 1: a corner lift carried across the page. Row 2: the same drag taken at heights from the top corner to the bottom one, through `grabPoint` and `heldPoint` as in the app. Row 3: a turn completing, carried on to `turnedPoint` until the curl has left over the edge. The shape never jumps. |
| `compare/` | Only with `--ref-*`: the references next to the prototype, and the full-size frames. **Git ignores this folder and it must not be committed:** it holds the reference screenshots, which show copyrighted book text. Keep the screenshots outside the repository. |

## The model, as measured on the references

Two Kindle screenshots (1440 x 3168) were the reference: a corner lift and a middle grab. They were measured
row by row: the paper's free edge, the roll's outline, the brightness across the roll and the shadows.

- **The bend is a cylinder, in both cases.** The roll's outline runs exactly parallel to the fold. On the corner
  lift it is the line x = 1217 - 0.5 (y - 1864) all the way down, so the roll does not taper and there is no
  cone. On the middle grab the free edge leans 10.17 degrees and the outline 5.09 degrees. That is exactly 2 to 1,
  as reflecting the edge across a leaning fold requires. The narrow tip of the corner lift comes from the page
  running out where the fold meets its edges, not from a cone. The fore-edge arching over the roll gives the
  flap's curved outline. The fitted cylinder predicts that arc at x = 808 on row 2248; it is measured at 808.
- **Pose in closed form** (`curlPose`). The fold is the perpendicular bisector of the move from the held point
  to the finger, set back by half the paper the roll takes up (pi r / 2). The held point then lands exactly
  under the finger: 0.0 px in every sample pose. Paper past the fold wraps half a turn round the roll, and the
  rest lies back over the page as a flat, mirrored flap. Nothing stretches.
- **Radius.** It is 279 px for the corner lift, carried 1247 px (0.87 of the width), and about 272 px for the
  middle grab, carried 0.69 of the width. Both are 0.19 of the width. `rollRadius` grows as just under d / pi and
  levels off at `ROLL_MAX` = 0.2 of the width.
- **Light across the roll.** B = 1 - 0.3 m - 0.13 m^4, with m = (v / r)^2, the squared sine of the paper's tilt.
  It is 1 where the paper is flat and 0.57 edge-on, and never black. Both references agree with it within 1 to 2
  levels of 255, on both faces of the roll.
- **Shadows.**
  - On the next page beside the roll: 12% at the outline, falling off as exp(-x / 0.235 r).
  - Under the flap's free edge: a soft ramp from 9% at the edge to nothing about 40 px away (0.17 r).
  - The roll's upper half casts the same kind of shadow on the inside of the roll.
  - There are no lines, steps or black anywhere.
- **Back of the page.** It is paper-bright, and its mirrored text keeps 72% of the page's ink contrast.

## Prototype against the references

With the sample poses placed where the references put the corner and the fore-edge's middle:

| | Corner lift | Middle grab |
|---|---|---|
| Roll outline | within 0 to 5 px, rows 1750 to 3000 | within about 6 px |
| Free edge of the flap | follows the measured arc | within about 5 px (6 to 8 px at the top edge) |
| Light across the roll | within 1 to 3 levels | within 1 to 3 levels |
| Shadow on the next page | matches | matches |

Only the shape and the look were matched; the reference text is different from the prototype's.

## Two more references, middle grabs

Two later Kindle screenshots of middle grabs (also 1440 x 3168, kept outside the repository) were fitted the same
way, as a check on the model rather than an input to it. Neither changed it.

| | First | Second |
|---|---|---|
| Lean of the roll's outline | 15.6 degrees | 12.0 degrees |
| Lean of the fold | 15.8 degrees | 11.5 degrees |
| Lean of the flap's free edge | about 31.3 degrees: twice the fold's, as a cylinder requires | about 24.0 degrees: twice again |
| Roll radius | 272 px, 0.189 of the width | 280 px, 0.194 of the width |

Measured across one row of the first, against the model:

- Light on the roll: 236, 216, 179 and 144 at 0.5, 0.7, 0.9 and 1 of the radius from the fold. B predicts 236,
  216, 179 and 145.
- Shadow on the next page just past the outline: 12.5%. The model has 12%.
- Under the flap's free edge: a ramp from 251 to 232 over about 48 px. The model ramps from 9% to nothing over
  0.17 r, about 46 px.
- Back of the page: mirrored text at about 74 against black print on the front, so 71% of the contrast. The model
  keeps 72% (`BACK_INK`).

The shader rendered at the fitted poses matches both, including the narrow tube at the top and the grey band
along the flap's top edge. Two small differences are left. Along that top edge the reference has a flat band
(9.4%, about 31 px wide) with crisp edges, where the model has a soft ramp from 9% over about 46 px; it stays soft
because the brief rules out hard lines. And the reference shows a thin bright line at the end of the roll, in its
top 60 px, which the model does not draw.

## Behaviour that is not in the references

These parts are the app's own choices, and they are covered by the unit tests:

- **Where the finger takes hold** (`grabPoint`). It takes the fore-edge at the height of the touch. Near the top
  or bottom it takes the corner, with a smooth blend between, so moving from a corner to the middle never jumps.
- **Catching up** (`heldPoint`). A touch some way in from the edge brings the edge under the finger over the
  first 0.16 of the width of travel. On a turn back the previous page comes in from off the left edge, over
  0.3 of the width.
- **Lean** (`LEAN`). A page held partway along its edge would lift its far end all at once if the fold leant
  with every early sideways move. So the lean is limited while the drag is short: the far end lifts at most
  twice the move more than the held point does. A corner is never limited.
- **Release** (`shouldCommit`, `turnedPoint`). The turn commits past 40% of the width of finger travel, or on a
  flick faster than 500 px/s; a flick back cancels. The held point then springs, from its own velocity
  (`heldVelocity`), either off the left edge, far enough that the roll and its shadow have gone, or back to flat.

## Checks

- `src/__tests__/curlgeometry.test.ts` tests the geometry: the held point under the finger, continuity, the
  mirror symmetry, the lean limit, the radius, catch-up and velocity, the commit thresholds, and that a turn
  finishes off the page.
- `src/__tests__/curlshader.test.ts` compiles the shader with CanvasKit and renders six poses over textures that
  encode their own coordinates. It checks, pixel by pixel, that the shader shows the layer and the page point
  `curlLayers` predicts. It also checks that shadows fall on the stacked page edges and that nothing but the
  lifted paper is drawn past the page area.
