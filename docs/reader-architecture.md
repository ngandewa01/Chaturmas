# Reader: fixed pagination and page curl

## Current structure (after M2.20)

The app has **one reading experience: modern Unicode Marathi text**. The original-page mode (मूळ पाने), the mode
selector, page zoom and scanned-page rendering were removed in M2.20. There are no scan assets in the repository.

- Route: `src/app/reader.tsx` (`/reader`). It renders `TextPage` for every page, with the Aa sheet
  (`ReaderSettings`: text size, line spacing, पुस्तक / स्क्रोल layout, paper colour), previous / next, a scrubber
  and a bookmark button.
- Pages: `src/content/pageManifest.ts` (fixed count, stable ids such as `main.p001`, placeholder text marked as test
  content). Bookmarks store the manifest id and route `/reader`; they are in memory only, so nothing was migrated.
- Page turn: `usePageTurn` (gesture and spring state) drives `PageTurnView`, which uses the Skia curl
  (`SkiaCurl`, `curlGeometry`, `curlShader`) over textures of the previous, current and next text pages
  (`BookPage`, `PageCurl`), with the layered React Native curl as fallback. Texture keys are
  `paper:fontSize:lineSpacing`, so a settings change refreshes the textures. Textures are disposed when replaced,
  abandoned or unmounted.
- In-page scrolling (M2.29): a page that scrolls inside itself reports scroll begin and end to `PageTurnView`; its texture is
  invalid from the begin and is recaptured alone about 120 ms after the scroll settles. See `docs/M2.29-scroll-texture-fix.md`.
- Shared code kept on purpose: the curl, textures and gesture code were never specific to scans.
- Tests: `src/__tests__/reader.test.tsx` renders the screen and asserts there is one mode (no selector, no zoom,
  no मूळ पाने), navigation, boundaries, settings and bookmark ids.
- Not verified: behaviour on any phone with this change, performance, iOS, real Devanagari text.

Typography and layout: see `docs/M2.22-typography-layout.md`. Book content (source schema, generated pages, validation): see `docs/book-content-architecture.md`.

The sections below are the earlier brief status and design notes, kept for history.

Status of the "text reader: fixed pagination and realistic page curl" brief. Placeholder content only:
there is no book text in the app yet (M4), and nothing here may invent or alter religious text.

## Status against the brief

| Part | State |
|---|---|
| Inspect repo, versions, current reader | Done (below) |
| Fixed page manifest, stable page ids, validator, overflow policy | Done: `src/content/pageManifest.ts`, tests in `src/__tests__/pagemanifest.test.ts` |
| Bookmarks use stable page ids | Done: `modern:main.p002`, not `modern:page-2` (bookmarks are in memory only, so no migration) |
| Curl matched to the Kindle reference (corner lift, middle grab) | Done offline: a cylinder fitted to two reference screenshots, rendered and compared (`docs/page-curl-prototype/README.md`) |
| Curl as a GPU shader (SkSL) | Done; compiled and checked pixel by pixel against the geometry in a unit test (CanvasKit) |
| Shader inside the app (`@shopify/react-native-skia` 2.14.0, page textures, UI-thread uniforms) | **Written; not yet seen running on a device.** `src/components/SkiaCurl.tsx`, `curlShader.ts` |
| Gesture: held point under the finger, release spring from the finger's velocity, 40% / flick commit | Written and unit-tested (`usePageTurn`, `curlGeometry.ts`); not yet felt on a device |
| Adjacent-page preloading and texture cache | Written: previous/current/next pages stay mounted behind the page and are captured at rest (`PageTurnView`) |
| Fallback | The layered React Native curl (`PageCurl.tsx`, same geometry, 12 strips) is used on web, in tests, and whenever Skia, the shader or texture capture is unavailable |
| Typography verification on Android/iOS (conjuncts, matras, verses) | Not done. Needs real text and devices |
| Frame-rate measurement on Android/iOS, low-end hardware, landscape | Not done. Nothing has been measured on a device |
| Reduce Motion | Existing behaviour kept: taps swap pages instantly, dragging still works |

## Findings

- Versions: Expo ~58.1.3, React Native 0.88.2, React 19.3.0, Reanimated ~4.7.1, react-native-worklets ^0.13.3,
  react-native-gesture-handler ~3.3.0. Skia is installed (see below).
- `@shopify/react-native-skia` 2.14.0: MIT licence, active (releases through Oct 2026). Peer ranges
  (react >=19, react-native >=0.78, reanimated >=4, worklets >=0.7) cover the installed versions on paper.
  `npx expo install --check` cannot run in the build container (api.expo.dev is blocked), so the exact
  Expo-pinned version still has to be confirmed where Expo's API is reachable.
- No suitable open-source React Native page-curl library exists (searched npm and GitHub; the candidates are
  unmaintained or use pre-Reanimated-2 APIs). StPageFlip (MIT) supplies the fold geometry only.
- The layered fallback is transform-only React Native. It builds the roll from 12 foreshortened strips, each
  holding a copy of the page. That is why it is costly, and why its light steps from strip to strip; the GPU
  curl is the one to judge the look by.

## Rendering approach

Text is rendered by React Native's own text engine (so Devanagari shaping, conjuncts and matras are the
platform's), then captured once as a texture per page. The curl is a Skia `RuntimeEffect` over those textures:

```
current page (texture) + next page (texture) + fold point, normal, radius  ->  one fragment shader
```

The model was fitted to two Kindle screenshots (`docs/page-curl-prototype/README.md`). It is a cylinder. The
paper past a straight fold rolls half a turn round it and the rest lies back over the page, mirrored and back
side up. A corner lift narrows to a point because the page runs out where the fold meets its edges, and the
fore-edge arching over the roll curves its outline. A middle grab makes a tall ribbon of even width.

- **Pose.** `curlPose` works the pose out in closed form from the point the finger holds (the fore-edge at the
  touch's height, or a corner) and where the finger is. The held point lands exactly under the finger.
- **Per pixel.** The shader works backwards from each pixel's distance past the fold to the paper that lands
  there, in closed form: no loops, at most three texture reads. It finds the flap, the back of the roll, the
  printed face inside it, and the flat page or the page underneath.
- **Light and shadows.** The light across the roll and the shadows were fitted to the reference and are smooth
  functions of distance. The shadows stay on the page area; past it only the paper itself is drawn.
- **Each frame.** One draw call per frame and no React renders: the uniforms come from Reanimated shared values
  on the UI thread. The canvas reaches past the page area to the screen's edges, under the system bars (the
  safe-area insets), and over the status line below the page (whose text still draws on top), so the frame never
  cuts the curl off. The status line is measured, not assumed to be its least height (32), since it grows with the
  system font size. A flap lifted by a finger below the corner it holds rises well above the page, so the top
  matters as much as the sides. While the menu is open the canvas shrinks with the page, and a drag maps the
  finger back onto the page (`onPage`), so the held point stays under it. Shrunk, the canvas reaches further
  (`canvasBleed`, worked out for the shrink's final scale and shift), so that on screen it still meets the screen's
  edges: at the plain bleed it stopped about 5 px past the smaller page.
- **The finger.** The finger is where it came down plus the pan's travel, not the touch position the gesture
  reports. That position jumps when a second finger lands or one lifts (to the newest finger on Android, to
  between the fingers on iOS), and the travel does not. Opening another page while a drag is still going on (the
  scrubber, or switching layouts) lets go of the drag: its finger no longer moves the page, and lifting it does
  nothing.
- **The start of a drag.** The pan reports nothing until the finger has moved 12 px (`activeOffsetX`). The held
  point's catch-up is measured from where the finger is when the drag takes hold, not from where it came down, so
  the first frame is the page as it lay and the curl grows from there. Measured from the touch, the first frame
  showed part of the catch-up at once: in the tests, whose travel runs from the touch, 14 px at the fore-edge and
  45 px in the middle of a 300 px page. On a device RNGH starts the travel again from 0 as the pan activates
  (Android, iOS and web alike), so there the old first frame showed only the catch-up of the first move after
  activation (about 21 px for a 5 px move from the middle), and the fix mostly delays the curl by one frame. The
  40% that completes a turn is still the pan's travel; on a device that is measured from where the pan activated.
- **The layered curl.** The page lying flat and the shadows stay clipped to the page area, as the shader keeps its
  shadows. The lifted paper (the roll's strips and the flap) is drawn over the pages in a layer of its own that is
  not clipped, so it goes past the page area as the GPU curl does. This curl is the one seen on the web, without
  Skia, and on any turn begun before the textures are ready: a second quick flip, or a turn just after an in-page
  scroll (M2.29).
- **Screen readers.** TalkBack and VoiceOver reach only the pages shown as themselves: the page at rest, and the
  two pages of a layered turn. The neighbours kept mounted behind the page for their textures, and the leaf of a
  GPU turn (a flat page under the canvas, which draws it from its texture), are hidden from them
  (`accessibilityElementsHidden`, `importantForAccessibility="no-hide-descendants"`), as are the layered curl's
  static copies of the page. These props do not change how a view is drawn, so the captures should be unchanged.

Text is never rasterised in a way that bypasses shaping, because it is captured from the already shaped native
view.

The geometry lives in `src/components/curlGeometry.ts`. Everything uses it: the shader's inputs, the layered
fallback, the gesture, the offline prototype (`docs/page-curl-prototype/render.js`) and the tests.

## Verified, and not verified, on a device

Nothing in this curl has run on a phone yet. The first device screenshots, from test APK 0.2.21 and labelled "GPU
curl", show the cone curl that came before it: that build was made before this curl was merged. Their stepped
shadows, dark wedge under the roll, hard edge lines and faint back text all come from that earlier shader. This
curl's first device build is 0.2.24 (versionCode 25). (0.2.22 and 0.2.23 are builds from another branch, without
this curl.) 0.2.25 (versionCode 26) adds the review fixes: the start of a drag, screen readers, the layered curl's
lifted paper past the page area, the canvas while the menu is open, and the measured status line. What was verified:

- The shape and the look, offline. CanvasKit (Skia's WebAssembly build, the same SkSL compiler) rendered the
  app's shader, on the CPU in Node, and the result was compared with the reference screenshots. Outline within
  0 to 6 px, light within 1 to 3 levels of 255.
- The shader's arithmetic against the geometry, pixel by pixel (`src/__tests__/curlshader.test.ts`).
- The geometry and the gesture's maths (`curlgeometry.test.ts`).
- The gesture wiring with simulated drags (`bookpage.test.tsx`): taking hold, commit at 40% or a flick,
  settling back, turning back, a second finger, and the scrubber used during a drag. The simulated pan reports the
  event that activates it as an update too, as RNGH does on a device.
- The start of a drag (`bookpage.test.tsx`): taken at the fore-edge, in the middle, near the spine, and for a turn
  back, with the travel measured from the touch and from where the pan activated, the first frame is the page as it
  lay, and no later frame moves the held point further than the catch-up's steepest slope times the finger's move.
- The layered curl's lifted paper: no view fixed to the page area clips it, only the fold's own windows, while the
  flat page and the shadows are still clipped to the page area (`bookpage.test.tsx`).
- Screen readers: at rest only the page being read is reachable, of the three pages mounted with Skia, and during a
  GPU turn the leaf is not (RNTL's queries, which skip what is hidden from them; `skiatextures.test.tsx`).
- The canvas while the menu is open: its edges, scaled and moved with the page, land on the screen's
  (`canvasBleed` in `bookpage.test.tsx`; what the canvas is given in `skiatextures.test.tsx`). The reader measures
  the status line for the bleed and the shrink (`reader.test.tsx`).
- The layered fallback (`pagecurl.test.tsx`): every one of its styles follows the turn (Reanimated re-runs a style
  only for the shared values in its own closure, not those reached through a function it calls); its strips cover
  the whole roll at every pull, the top turned over; and its static copies of the page are clipped to the paper.
  Once the roll's radius passes 1.25 strips (0.065 of the page width, after about the first fifth of the width
  of pull) every part of it is drawn within 2.5 px of where the cylinder puts it. A smaller roll is coarser,
  because the 12 strips are sized for the full roll: drawn up to about 10 px wider than it is in the first
  10 px of a pull, and 4 to 7 px off up to 50 px.
- Typecheck and lint are clean.

Not verified:

- That the shader compiles and runs in the app's Skia on Android and iOS. If the SkSL itself is rejected the app
  keeps the layered curl, and the debug label in the page's corner says which curl is in use. But that check
  runs on the CPU and is the same on every device (the CanvasKit test makes it too). The GPU program is built on
  the first draw; if a phone's driver rejected it, the canvas would stay empty during a turn, with no fallback,
  and the label would still say "GPU curl". A device run is the only check.
- That `makeImageFromView` captures the page views on React Native 0.88.
- The frame rate on any phone, the feel of the finger tracking and of the release spring, and how a reading
  page's own vertical scrolling interacts with diagonal drags.
- The layered fallback's look on a device (it only ran in tests), including its lifted paper past the page area.
- Dragging while the menu shows the page smaller (the finger mapping through the shrink) has only run in tests, and
  so has the canvas reaching the screen's edges then.
- The start of a drag on a device: whether the first frames feel smooth.
- TalkBack and VoiceOver themselves: only the props, and RNTL's reading of them, are tested.
- The status line at large system font sizes.
- Landscape, tablets and right-to-left.

A page captured as a texture is a picture of it at rest. If the reader scrolls a long page after it was
captured, the curl starts from the unscrolled picture. That cannot happen with today's placeholder pages, but
it can with real text at large sizes. (Since M2.29 such a page is captured again once its scroll settles, and a turn
begun before that uses the layered curl: `docs/M2.29-scroll-texture-fix.md`.)

## Overflow policy

Page identity and bounds are fixed. If text does not fit (bigger text, small screen, landscape) the page body
scrolls inside the page. Nothing is clipped, shrunk or moved to another page. `detectOverflow` reports it.

## Next steps (in order)

1. Run the Skia build on real Android and iOS devices and confirm texture capture (`makeImageFromView` on
   React Native 0.88 element refs is the main unknown), the look against the reference, and that the debug
   label reads "GPU curl" during a turn rather than a layered fallback.
2. Measure frame times on real Android and iOS devices, including a low-end Android phone, before any claim.
3. Recapture a page's texture when it is scrolled. Reuse textures already captured after a turn, so that quick
   page flips use the GPU curl, not the layered one.

## Kindle-style reading (after M2.22)

In the **book** layout the reader opens as the page plus a one-line footer ("पान 2 / 3" and the percentage). The
header (back, Aa, bookmark), the settings sheet and the previous / next / progress bar are the *menu*:

- A tap in the middle of the page (outside the outer 28% on each side) shows or hides the menu. The footer line is
  also a button for the same, so TalkBack users have a way in.
- A tap on the outer 28% turns the page (`tapZone`, in `BookPage.tsx`) and puts the menu away. Dragging still turns
  the page with the curl; the tap and the drag are composed as simultaneous gestures and a tap fails once the finger
  moves more than 10 px.
- The menu overlays the page, so opening it never resizes the page or its captured textures.
- The **scroll** layout is unchanged and always shows its bars.

The page is **flat**: the stacked page edges on the right and bottom were removed, and there is one soft shadow.
While the menu is open the single page shrinks (`shrink` in `PageTurnView`) to sit between two opaque bars: the
header at the top, and a bottom panel with "पान 2 / 3 · 67%", previous / next buttons and a **page scrubber**
(`PageScrubber`: drag the thumb or tap the track, the label follows the finger, the page changes when it lifts;
adjustable for TalkBack). The shrink is a transform on a wrapper outside the captured views, so page size and
textures are unchanged; its scale and shift come from the measured bar heights. Neighbouring pages are not shown.
The shrink and the scrubber's finger position (`locationX`) have only been exercised in tests, not on a phone.

## Aa sheet (Kindle-style)

`ReaderSettings` is a bottom sheet with three tabs, like a Kindle's Font / Layout / Themes:

- **अक्षर (text):** text size (6 steps, buttons disable at the ends) and the text face (पुस्तकी serif or साधा sans, both
  Noto Devanagari faces already bundled).
- **मांडणी (layout):** पुस्तक / स्क्रोल, and line spacing (1.6, 1.8, 2.0).
- **थीम (theme):** four presets that set text size and spacing together (दाट 16 / 1.6, सामान्य 18 / 1.8, मोठे 22 / 1.8,
  कमी दृष्टी 26 / 2.0; the one in use is ticked), then the three paper colours.

While the sheet is open it replaces the menu bars and the page grows back to full size, so the page above reflows live
as you change a setting. The sheet is not modal to screen readers, because the page above is the preview. The text
face is part of the texture key, so the curl never shows the old face. Not built: a brightness slider (screen
brightness needs a new dependency, `expo-brightness`, and the phone's own brightness control already works) and a
"More" tab (nothing to put in it). Not seen on a phone yet.

## Rendering generated pages (M2.24)

`TextPage` (reader.tsx) is now a thin wrapper: it puts `PageBlocks` (components/PageBlocks.tsx) inside the page's
scroll view (book layout) or plain view (scroll layout). `PageBlocks` takes the generated `BOOK_MANIFEST`, a page index
and the reader's size, spacing and face, and draws the page's blocks in order:

| Block | Drawing |
|---|---|
| heading, level 1 (chapter) | ornament above, centred serif title at 1.25x the text size |
| heading, level 2 / 3+ (section, sub-section) | left-aligned serif title at 1.12x / 1x |
| paragraph | body text, left aligned, whole |
| list | one row per item; Devanagari numerals for an ordered list, a bullet otherwise |
| verse | each line on its own line, set in from a thin gold rule |
| note (editorial) | boxed, muted colour, headed "संपादकीय टीप": never mistaken for book text |
| placeholder (test only) | the standard "sample text" sentence |
| any other kind | a visible "[असमर्थित घटक: kind]" marker: a block is never dropped silently |

Every page of a test source ends with the "test content · नमुना पान N" label. Text size, line spacing and text face
change only how blocks are drawn: the page ids, the blocks on a page and their order do not change, and a page that no
longer fits scrolls inside itself as before. Page navigation, the scrubber and bookmarks use the manifest's page index
and page id.

Pipeline: book source → `validateSource` → `buildPageManifest` → `BOOK_MANIFEST` → `PageBlocks` → navigation and
bookmark state (page id). Unchanged: the page turn, fixed pagination, the settings sheet.
