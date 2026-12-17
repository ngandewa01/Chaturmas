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
  (`SkiaCurl`, `curlGeometry`, `curl.sksl`) over textures of the previous, current and next text pages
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
| Curl as a GPU shader (SkSL), verified on real page images | Prototype done and rendered: `docs/page-curl-prototype/` |
| Shader inside the app (`@shopify/react-native-skia` 2.14.0, page textures, UI-thread uniforms) | **Written, builds in CI; not yet seen running on a device.** `src/components/SkiaCurl.tsx`, `curlShader.ts` |
| Adjacent-page preloading and texture cache | Written: previous/current/next pages stay mounted behind the page and are captured at rest (`PageTurnView`) |
| Fallback | The layered React Native curl is used on web, in tests, and whenever Skia, the shader or texture capture is unavailable |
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
- Current implementation (0.2.7): transform-only layers in plain React Native. It builds the roll from 12
  foreshortened strips, each holding a copy of the page. That is why it is costly, and why it cannot be a true
  curl: it has no per-pixel shading, no perspective and no exact cylinder.

## Rendering approach

Text is rendered by React Native's own text engine (so Devanagari shaping, conjuncts and matras are the
platform's), then captured once as a texture per page. The curl is a Skia `RuntimeEffect` over those textures:

```
current page (texture) + next page (texture) + finger position/angle + radius  ->  one fragment shader
```

Per pixel it computes the distance past the contact line under the finger and maps it onto a cylinder:
the rising side shows the printed face, the falling side the underside (mirrored, faded text), the rest of the
paper is rolled away, and the next page shows with a roll shadow. One draw call per frame, no React renders,
uniforms driven from Reanimated shared values on the UI thread. Text is never rasterised in a way that
bypasses shaping, because it is captured from the already shaped native view.

Prototype: `docs/page-curl-prototype/curl.sksl`, rendered by `render.js` (CanvasKit, which is Skia's own web
build and the same SkSL) over two real screenshots of the app's pages, see `frames.png`. This proves the
geometry and look. It was rendered in software in Node, so it says nothing about speed on a phone.

## Overflow policy

Page identity and bounds are fixed. If text does not fit (bigger text, small screen, landscape) the page body
scrolls inside the page. Nothing is clipped, shrunk or moved to another page. `detectOverflow` reports it.

## Next steps (in order)

1. Run the Skia build on real Android and iOS devices and confirm texture capture (`makeImageFromView` on
   React Native 0.88 element refs is the main unknown), the look, and that the fallback is not silently used.
2. Release captured textures explicitly (`dispose`) instead of waiting for garbage collection.
3. Measure frame times on real Android and iOS devices, including a low-end Android phone, before any claim.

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
