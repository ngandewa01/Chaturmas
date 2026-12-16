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
   ```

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
builds the same debug-signed test APK with `scripts/apk-test-build.sh build`. The APK and its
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

Ask testers to report the phone model and Android version, then for each item: works, or what happened.

- Book layout: drag a page left to turn forward, right to turn back
- A short drag that is let go settles back; a quick sideways flick turns the page
- Scrolling a long page up and down never turns the page
- Drags that start at the very left or right edge of the screen (Android's Back gesture zone)
- Arrows: first page (back is greyed out), last page (forward is greyed out), rapid taps
- Scroll layout (Aa → स्क्रोल): scrolling, header page number, arrows, switching back to पुस्तक
- Original pages: zoom in, pan the scan, zoom out, then page turning works again
- Settings → Accessibility → Remove animations: arrows switch pages instantly
- TalkBack: every control is announced and the arrows turn pages
