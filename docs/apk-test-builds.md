# Android test builds (APK)

Test APKs let people try the app on an Android phone before there is a real release.
**They are test builds only**: placeholder content, signed with the Android debug key, not for the
Play Store and not production-ready. A production release needs its own upload key (EAS or a
private keystore), the licensed book content, and device testing; none of that is covered here.

Test APKs live on the `apk-builds` branch, never in the application source branches.
That branch holds only the APK files, `builds.tsv` (one line per build) and a `README.md`
generated from it. Its history only moves forward: builds are added and never replaced or deleted.

## Requirements

- Node and the project's dependencies (`npm ci`)
- JDK 17 (`JAVA_HOME`)
- Android SDK command-line tools with licences accepted (`ANDROID_HOME`); Gradle downloads the
  platform, build tools and NDK it needs on the first build
- Push access to the repository

## Process

1. **Bump the version** in `app.json` for each build you share: `expo.version` (e.g. `0.2.1`) and
   `expo.android.versionCode` (whole number, always higher than the last). A higher versionCode lets
   a phone install the new build as an update over the old one.
2. **Commit and push** the source. The build script refuses to run with uncommitted changes,
   so every APK matches one commit.
3. **Build**:

   ```bash
   scripts/apk-test-build.sh build
   # where Maven Central rate-limits downloads:
   GRADLE_ARGS="-I $PWD/scripts/gradle-central-mirror.gradle" scripts/apk-test-build.sh build
   # 32-bit phones too (not needed for testing; use for the Play Console upload):
   ARCHS=arm64-v8a,armeabi-v7a scripts/apk-test-build.sh build
   ```

   Test builds compile **arm64-v8a only** by default (every current phone), which roughly halves the
   native compile time. The APK will not install on old 32-bit-only phones.

   This generates `android/` with Expo prebuild (it is not committed), runs
   `./gradlew assembleRelease`, then writes to `dist/apk/` (ignored by git):
   - `sampurn-chaturmas-<version>-<commit>.apk`
   - a `.json` manifest with the version, versionCode, full source commit, build time (UTC),
     size in bytes, SHA-256 and the signing certificate's SHA-256. The script checks the
     signature with `apksigner` when it is installed.
4. **Publish**:

   ```bash
   scripts/apk-test-build.sh publish dist/apk/sampurn-chaturmas-<version>-<commit>.apk.json
   ```

   This re-checks the APK against its manifest, refuses if the source commit is not pushed or a
   build with the same file name already exists, then adds one commit to `apk-builds` on top of
   the current branch tip (APK + updated `builds.tsv` + regenerated `README.md`) and pushes it
   without force. It never checks out the branch or touches your working tree. Finally it
   downloads the APK back from GitHub and stops with an error unless the SHA-256 matches. It prints
   the download link:

   `https://github.com/ngandewa01/Chaturmas/raw/apk-builds/<file>`

## Building on GitHub

`.github/workflows/android-test-build.yml` runs on every push to `claude/**` and `main`, and can be
started by hand from the Actions tab (Run workflow). It runs the type check, lint and tests, then
builds the same debug-signed test APK (arm64-v8a only; a manual run builds both architectures) with `scripts/apk-test-build.sh build`. The APK and its
manifest (version, commit, size, SHA-256) are in the run's **Artifacts** section for 30 days, and the
manifest is also shown in the run summary. The workflow does not publish to `apk-builds`; use
`publish` for that.

## Checking a download by hand

```bash
curl -fsSLO https://github.com/ngandewa01/Chaturmas/raw/apk-builds/<file>
sha256sum <file>   # macOS: shasum -a 256 <file>
```

Compare with the SHA-256 in the branch's README.

## Device test checklist

For testers of a **test build** (placeholder content, debug-signed). Please report the phone model,
Android version, build version (from the file name) and, for each item, "works" or what happened.
A screen recording of any problem helps most.

Setup: install the APK, open **Library → वाचन सुरू करा** (or पुढे वाचा). Pages 1 to 3 hold a short placeholder
text. To test long-page scrolling you need more text than a screen; if the placeholder is short,
say so and skip those items.

### A. Reader gestures (book layout, पुस्तक)

- [ ] Drag a page left: it turns forward with the page edge under your finger
- [ ] Drag a page right: it turns back to the previous page
- [ ] A short drag, then let go: the page settles back and does not turn
- [ ] A quick sideways flick turns the page, even if short
- [ ] Scroll a long page up and down: it never turns the page by accident
- [ ] Diagonal drags: mostly vertical scrolls, mostly sideways turns (note any that surprise you)
- [ ] First page: dragging right does nothing; the back arrow is greyed out
- [ ] Last page: dragging left does nothing; the forward arrow is greyed out
- [ ] Arrows turn pages; tapping an arrow quickly several times never skips past the ends
- [ ] Tapping the page text does not turn it
- [ ] Android gesture navigation: a drag that starts at the very left or right screen edge may be taken by
      the system Back gesture. Note what happens

### B. Settings sheet (Aa)

Open it with **Aa** and check that each way of closing works, from a fresh open each time:

- [ ] **✕** (top right of the sheet) closes it
- [ ] Tapping the dimmed page outside the sheet closes it
- [ ] Tapping **Aa** again closes it
- [ ] The phone's **Back** button or gesture closes the sheet and stays in the reader
      (a second Back leaves the reader)
- [ ] Opening and closing the sheet never moves the page: same page number, same place on the page
- [ ] While it is open, text size and line spacing (आधुनिक मजकूर), page colour and
      पुस्तक/स्क्रोल all respond
- [ ] The sheet fits on screen, and scrolls if the phone is small

### C. Scroll layout and the toolbar that follows your scrolling (स्क्रोल)

- [ ] Aa → **स्क्रोल**: pages appear one below another, on the same page you were reading
- [ ] Scroll down: the large header scrolls away with the page and a slim bar
      (title and page, Aa, bookmark, back) slides in
- [ ] Keep scrolling down: the slim bar tucks away and the text fills the screen
- [ ] Scroll up a little: the slim bar comes back; tiny wiggles do not bring it back
- [ ] The text never jumps or shifts while the toolbar moves
- [ ] Slim bar: title and page number are readable, and the page number changes as you pass a page
- [ ] Slim bar: Aa opens the settings sheet, the bookmark button saves a bookmark, back leaves the reader
- [ ] Arrows move one page; the page top is not hidden under the slim bar
- [ ] Switching back to **पुस्तक** keeps you on the same page, and the full header is back

### D. Accessibility

- [ ] **TalkBack on**: every control is announced with a name (back, Aa/settings, bookmark, previous
      page, next page, ✕, layout and colour options)
- [ ] TalkBack: on page 1 "मागील पान" is announced as unavailable; on the last page "पुढील पान" is
- [ ] TalkBack: only the visible toolbar is read (not both the large header and the slim bar)
- [ ] TalkBack: with the settings sheet open, the page behind it is not read
- [ ] Touch targets: icon buttons are easy to hit with a thumb (48 dp)
- [ ] **Text scaling**: Settings → Display → Font size at the largest setting. Header, slim bar, sheet
      and footer still fit, with nothing cut off or overlapping
- [ ] **Reduce Motion** (Settings → Accessibility → Remove animations): arrows switch pages instantly;
      dragging a page still follows your finger; the toolbar still works
- [ ] Dark mode: header, slim bar and sheet are readable

### E. Compared with a reference reading app

The product owner supplied a screen recording of a Kindle-style reader as the model for how reading
should feel. Our build does **not** match it in the points below. They are not defects in this test
build; they are candidates for a later milestone, and feedback on which matter most is welcome.

| Reference app | This test build |
|---|---|
| Page curls from the corner and the back of the page shows through, text mirrored | Since 0.2.10 the page curls on the GPU (cone from a corner, cylinder from the middle) with the mirrored back showing; see section F. Not yet verified against the reference on a device |
| Aa opens a bottom sheet with a grab handle and tabs: Font, Layout, Themes, More | Aa opens a sheet at the top with all options in one list |
| Font choices, a font-size slider, margins, alignment, a brightness slider | Text size and line spacing buttons, three paper colours, layout switch |
| "Continuous Scrolling" is a switch in Layout; page turn is off while it is on | Layout choice is a पुस्तक / स्क्रोल control |
| Toolbar has contents, search and bookmark; a scrubber and page number sit at the bottom | Back, Aa and bookmark; arrows and a progress bar at the bottom |

Tell us which of these you would want first.

### F. 0.2.17: reader fixes from the M2.17 audit

What changed in 0.2.17 (no geometry or feature change): captured page textures are now released instead of left to
the garbage collector. (M2.20 later removed the original-page mode and zoom, so the mode and zoom checks below
apply to 0.2.17 only and no longer exist in the app.) Please report the phone model, Android version and build version with each result.
Do not record a result as "works" for anything you did not try.

**A. Texture lifecycle** (look for stale or wrong page images, flicker, or a page that shows another page's content)

- [ ] Turn forward through all three pages with drags, then back to the first, three times round
- [ ] Do the same with the arrow buttons only, including tapping an arrow several times quickly
- [ ] ~~Mode switching and zoom checks~~ removed in M2.20 (0.2.17 only; those controls no longer exist)
- [ ] Change text size and line spacing in the Aa sheet, then turn a page: the curl shows the new size
- [ ] After many turns (about 30), the app is still smooth, and the label still reads "GPU curl" during a turn

**B. GPU curl** (appearance only; the geometry is unchanged)

- [ ] The label top-left reads "GPU curl" during a turn and "GPU curl ready" at rest (a label that says "layered curl" or "capture failed" means the fallback is active: note the exact words)
- [ ] Lift a **bottom** corner: a cone, with the flap narrowing to a point on the bottom edge
- [ ] Lift a **top** corner: the mirror image
- [ ] Pick the page from the **middle**: a ribbon of nearly constant width
- [ ] Start at the middle and move your finger up or down: the shape changes smoothly, with no jump
- [ ] The page edges at the right and bottom stay still while the curl passes over them

**C. Reduce Motion** (Settings, Accessibility, Remove animations)

- [ ] Arrow taps switch the page at once, with no curl
- [ ] Dragging a page still follows your finger and curls (this is the intended behaviour)

**D. General regression**

- [ ] Vertical scrolling (**स्क्रोल** layout): smooth, the toolbar still collapses and returns
- [ ] Aa sheet: opens, closes (including the back button), every control works
- [ ] Page scrubber and arrows: progress matches the page; arrows grey out on the first and last page
- [ ] Bookmark a page, turn away, come back: it is still marked; remove it; the mark goes
- [ ] First page: dragging right does nothing. Last page: dragging left does nothing

**Not covered by this build:** there is no real book text, so a page taller than the screen cannot be tested; a
captured page does not refresh after scrolling inside it (recorded as risk R1 in `docs/M2.17-reader-audit.md`).

### G. 0.2.17 physical-device results (M2.19)

**Status: not yet run.** Every result below is NOT TESTED until a person has tried it on a phone. These rows were written
without any device access and no result may be filled in from inference. Allowed results: **PASS** (personally tested,
working), **FAIL** (tested and failed, with steps and a screenshot or recording), **NOT TESTED**, **INCONCLUSIVE**
(attempted, unclear). A missing visible fault is not evidence of memory release: do not record a memory or
frame-time result without a measurement.

| Field | Value |
|---|---|
| APK | `sampurn-chaturmas-0.2.17-4eda64b.apk`, version 0.2.17, versionCode 18 |
| Source commit | `4eda64bc1aef4328d97b63fbf8fe81705ed6510f` |
| SHA-256 | `b04e3211593a97f0f531775beadba9d56a270a7f73e6083022250b458db38caa` |
| Phone model | _not recorded_ |
| Android version | _not recorded_ |
| Installed app version (Settings, Apps) | _not recorded_ |
| Tester and date | _not recorded_ |

| # | Check | Result | Notes, steps, screenshot or recording |
|---|---|---|---|
| 1.1 | Installs over 0.2.16 without uninstalling | NOT TESTED | |
| 1.2 | App launches; existing data (bookmarks, reader settings) still there | NOT TESTED | |
| 2.1 | Repeated forward and backward turns by drag: no crash, blank page or corruption | NOT TESTED | |
| 2.2 | ~~Switch मूळ पाने / आधुनिक मजकूर~~ (0.2.17 only; mode removed in M2.20) | NOT APPLICABLE | |
| 2.3 | Turns by gesture and by arrow buttons, mixed | NOT TESTED | |
| 2.4 | About 30 turns: still smooth, label still "GPU curl" (a visible check only; this is not a memory measurement) | NOT TESTED | |
| 3.1 | ~~मूळ पाने zoom~~ (0.2.17 only; zoom removed in M2.20) | NOT APPLICABLE | |
| 3.2 | ~~Repeat 3.1 after switching modes~~ (removed in M2.20) | NOT APPLICABLE | |
| 4.1 | Label reads "GPU curl" during a turn and "GPU curl ready" at rest | NOT TESTED | |
| 4.2 | Corner lift: cone, flap narrowing to a point, curved free edge | NOT TESTED | |
| 4.3 | Middle grab: ribbon of near-constant width during the drag | NOT TESTED | |
| 4.4 | Shadows, flap brightness, smooth change as the finger moves between middle and corner | NOT TESTED | |
| 4.5 | Fallback (label says "layered curl" or "capture failed"): only if it occurs; record the exact label | NOT TESTED | |
| 5.1 | Previous / next controls | NOT TESTED | |
| 5.2 | First page: drag right does nothing; last page: drag left does nothing | NOT TESTED | |
| 5.3 | Rapid taps on an arrow during a turn: never skips past a page or the ends | NOT TESTED | |
| 5.4 | Drag while the previous turn is still settling (ignored, no glitch) | NOT TESTED | |
| 5.5 | Reduce Motion on: arrows switch pages at once; dragging still follows the finger and curls | NOT TESTED | |
| 5.6 | Reduce Motion off: arrows animate the curl | NOT TESTED | |
| 5.7 | Vertical scrolling (स्क्रोल layout): smooth, toolbar collapses and returns | NOT TESTED | |
| 5.8 | Aa settings panel: opens, closes (including the back button), every control works | NOT TESTED | |
| 5.9 | Page scrubber matches the page; arrows grey out at the ends | NOT TESTED | |
| 5.10 | Bookmark: add, leave, return, still marked; remove | NOT TESTED | |

**Known issues confirmed on a device:** none recorded (nothing has been tested).

**Known issues from code review, not yet reproduced on a device** (see `docs/M2.17-reader-audit.md`): a page's captured
image is not refreshed after scrolling inside it (R1, only matters once a page is taller than the screen); the settle
spring's callback ignores whether it finished (R2); every rest recaptures all three pages (R3).

**Follow-up recommendations:** fill in this table from a real run; if any check fails, attach a screen recording; take a
frame-time and memory measurement on the phone (and on a low-end phone) before any performance change; turn off the
debug label and replace the placeholder iOS bundle identifier before any release.

### H. After M2.20: single-mode text reader (no build yet)

M2.20 made the app a modern text reader only (no मूळ पाने, no mode selector, no zoom). No APK has been built from
it. When one is built, the reader checks are: pages 1 to 3 show placeholder text marked as test content; arrows,
scrubber and drag turns work; first and last page boundaries hold; rapid arrow taps never skip a page; the Aa sheet
changes text size, line spacing, layout and paper colour; a bookmark survives turning pages (bookmarks are in memory
only); Reduce Motion swaps pages at once. Results stay NOT TESTED until someone runs them on a phone.

### I. 0.2.18: modern text-only reader (M2.21)

| Item | Value |
|---|---|
| Download | https://github.com/ngandewa01/Chaturmas/raw/apk-builds/sampurn-chaturmas-0.2.18-a7124d9.apk |
| Source commit | `a7124d9` (= M2.20 `1a83c7a` plus the version bump only) |
| Package | `com.example.sampurnchaturmas`, 0.2.18, versionCode 19, arm64-v8a |
| Size | 49,355,706 bytes |
| SHA-256 | `14529d50494103cb619d4d78710c198e1e0fadda3b780b7ab66169c309de274f` |
| Signer SHA-256 | `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` (debug key, test only; same as 0.2.17, so it installs as an update) |
| CI | `1a83c7a`: typecheck/lint/tests and Build APK both succeeded |

Tester and date: _not recorded_. Phone model and Android version: _not recorded_.
Every row stays NOT TESTED until a person runs it on a phone.

| # | Check | Result | Notes |
|---|---|---|---|
| 1 | Installs over 0.2.17 without uninstalling | NOT TESTED | |
| 2 | Launches; library screen shows no reading-mode cards | NOT TESTED | |
| 3 | Open the reader: one text reader, no mode selector, no मूळ पाने, no zoom | NOT TESTED | |
| 4 | Marathi text renders and wraps correctly (matras, conjuncts); page is marked as test content | NOT TESTED | |
| 5 | Previous / next buttons | NOT TESTED | |
| 6 | Page scrubber | NOT TESTED | |
| 7 | Bookmark add / remove, and it shows in the bookmark list | NOT TESTED | |
| 8 | Aa: text size and line spacing change the text; curl shows the new size | NOT TESTED | |
| 9 | Drag and tap page turn: label "GPU curl" (note exact words if not) | NOT TESTED | |
| 10 | Rapid taps; first page (no previous) and last page (no next) | NOT TESTED | |
| 11 | Reduce Motion on: arrows swap at once, drag still works | NOT TESTED | |
| 12 | Scroll layout: vertical scrolling and Aa sheet interaction | NOT TESTED | |

## Preview builds of the real content files (M2.31)

`EXPO_PUBLIC_BOOK_SOURCE=real scripts/apk-test-build.sh build` makes a test build whose reader shows the files in `content/book`
(currently only the contents page, printed page ५) instead of the artificial test pages. Without the variable every build and every test
uses the test source. In a preview build every page ends with "पूर्वावलोकन · पुस्तकाशी पडताळणी बाकी" because the text has not been verified
against the book and `validateForRelease` still refuses it. A preview build is for checking only: never a release. Bookmarks and the saved
position made on the test pages are kept but hidden (their pages do not exist in the real source), and the reader starts on the real page.
Each new chapter file must be imported in `src/content/realSource.ts`.

In a preview build, स्तोत्रे व आरत्या (from the home screen) lists the printed contents entries (title and printed page); an entry opens its page once the page is in the app, and is dimmed until then. Nothing opens yet, because only the contents page itself is in the real source.

## Demonstration pages (preview builds)

`EXPO_PUBLIC_DEMO_PAGES=1` together with `EXPO_PUBLIC_BOOK_SOURCE=real` adds two dummy reader pages (`src/content/demoPages.ts`) after the real files, so the page
turn can be tried while the book has no pages of its own. Two, because a single page has nothing to turn to. They are marked `demo`, say on the page
that they are not book content, are not in the printed index, and make `validateForRelease` fail (`demo-content`). Without the flag nothing changes.
