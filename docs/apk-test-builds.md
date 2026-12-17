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
the garbage collector, and the original-page zoom level is part of the texture key, so a zoom change refreshes the
page used by the curl. Please report the phone model, Android version and build version with each result.
Do not record a result as "works" for anything you did not try.

**A. Texture lifecycle** (look for stale or wrong page images, flicker, or a page that shows another page's content)

- [ ] Turn forward through all three pages with drags, then back to the first, three times round
- [ ] Do the same with the arrow buttons only, including tapping an arrow several times quickly
- [ ] Switch **मूळ पाने** and **आधुनिक मजकूर** several times, then turn pages: each page shows its own mode's content
- [ ] In **मूळ पाने**, change zoom (1x, 1.5x, 2x, 3x), then use the arrows: the curling page matches the zoom you see, not an earlier one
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
