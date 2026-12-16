#!/usr/bin/env bash
# Android TEST builds (placeholder content, debug-signed). Not for production or the Play Store.
#
#   scripts/apk-test-build.sh build                 build an APK from the current, committed source
#   scripts/apk-test-build.sh publish <manifest>    add that APK to the apk-builds branch, then
#                                                   download it back and check its SHA-256
#
# See docs/apk-test-builds.md for requirements and the full process.
set -euo pipefail

ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"
REPO_SLUG=${REPO_SLUG:-ngandewa01/Chaturmas}
BRANCH=apk-builds
OUT_DIR=dist/apk

die() { echo "error: $*" >&2; exit 1; }
json() { node -p "const m=require(process.argv[1]); $2" "$(realpath "$1")"; }

build() {
  [ -z "$(git status --porcelain)" ] || die "commit or stash your changes first: the APK must match a commit"
  : "${ANDROID_HOME:?set ANDROID_HOME to your Android SDK}"
  local commit short version vcode stamp
  commit=$(git rev-parse HEAD)
  short=$(git rev-parse --short HEAD)
  version=$(node -p "require('./app.json').expo.version")
  vcode=$(node -p "require('./app.json').expo.android.versionCode ?? 1")
  stamp=$(date -u +%Y-%m-%dT%H:%M:%SZ)

  echo "Building $version (versionCode $vcode) from $short for ${ARCHS:-arm64-v8a}"
  CI=1 npx expo prebuild --platform android --clean --no-install
  git checkout -- package.json # prebuild rewrites the run scripts; keep the committed ones
  [ -z "$(git status --porcelain)" ] || die "prebuild changed tracked files; inspect git status"
  echo "sdk.dir=$ANDROID_HOME" > android/local.properties
  # GRADLE_ARGS: extra Gradle options, e.g. "-I $ROOT/scripts/gradle-central-mirror.gradle" (an absolute
  # path: Gradle runs inside android/) when Maven Central rate-limits downloads.
  # ARCHS: CPU architectures to compile. Test builds default to arm64-v8a (every current phone), which
  # roughly halves the native compile time. Use ARCHS=arm64-v8a,armeabi-v7a for the full set
  # (32-bit phones, and the Play Console upload).
  # shellcheck disable=SC2086
  (cd android && NODE_ENV=production ./gradlew assembleRelease --no-daemon -PreactNativeArchitectures="${ARCHS:-arm64-v8a}" ${GRADLE_ARGS:-})

  local apk="$OUT_DIR/sampurn-chaturmas-$version-$short.apk"
  mkdir -p "$OUT_DIR"
  cp android/app/build/outputs/apk/release/app-release.apk "$apk"
  local size sha signer=""
  size=$(stat -c%s "$apk" 2>/dev/null || stat -f%z "$apk")
  sha=$( (sha256sum "$apk" 2>/dev/null || shasum -a 256 "$apk") | cut -d' ' -f1)
  local apksigner
  apksigner=$(ls "$ANDROID_HOME"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1 || true)
  if [ -n "$apksigner" ]; then
    "$apksigner" verify "$apk" || die "APK signature does not verify"
    signer=$("$apksigner" verify --print-certs "$apk" 2>/dev/null | grep -m1 'SHA-256 digest' | sed 's/.*: //')
  fi
  node -e '
    const [file, version, versionCode, commit, builtAt, size, sha256, signerSha256] = process.argv.slice(1);
    require("fs").writeFileSync(file + ".json", JSON.stringify({ file: require("path").basename(file), version, versionCode: Number(versionCode), commit, builtAt, size: Number(size), sha256, signerSha256, signing: "debug key (test only)" }, null, 2) + "\n");
  ' "$apk" "$version" "$vcode" "$commit" "$stamp" "$size" "$sha" "$signer"
  echo
  cat "$apk.json"
  echo "Next: scripts/apk-test-build.sh publish $apk.json"
}

publish() {
  local manifest=${1:?usage: publish <manifest.json>}
  [ -f "$manifest" ] || die "no manifest at $manifest"
  local apk file version vcode commit stamp size sha
  file=$(json "$manifest" m.file)
  apk="$(dirname "$manifest")/$file"
  version=$(json "$manifest" m.version)
  vcode=$(json "$manifest" m.versionCode)
  commit=$(json "$manifest" m.commit)
  stamp=$(json "$manifest" m.builtAt)
  size=$(json "$manifest" m.size)
  sha=$(json "$manifest" m.sha256)
  [ "$( (sha256sum "$apk" 2>/dev/null || shasum -a 256 "$apk") | cut -d' ' -f1)" = "$sha" ] || die "$apk does not match its manifest"
  git merge-base --is-ancestor "$commit" "origin/$(git rev-parse --abbrev-ref HEAD)" 2>/dev/null \
    || git branch -r --contains "$commit" | grep -q . \
    || die "source commit ${commit:0:7} is not pushed; push it first so the build can be traced"

  git fetch -q origin "$BRANCH"
  local base="origin/$BRANCH"
  git cat-file -e "$base:$file" 2>/dev/null && die "$file is already on $BRANCH; existing builds are never replaced"
  git cat-file -e "$base:builds.tsv" 2>/dev/null || die "$BRANCH has no builds.tsv"

  # The build list and README are rebuilt from builds.tsv; existing APKs are carried over untouched.
  local tsv readme blob tree new
  tsv=$( { git show "$base:builds.tsv"; printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$file" "$version" "$vcode" "${commit:0:7}" "$stamp" "$size" "$sha"; } )
  readme=$(render_readme "$tsv")
  blob=$(git hash-object -w "$apk")
  tree=$( {
    git ls-tree "$base" | grep -v -e $'\tREADME.md$' -e $'\tbuilds.tsv$'
    printf '100644 blob %s\t%s\n' "$blob" "$file"
    printf '100644 blob %s\tbuilds.tsv\n' "$(printf '%s\n' "$tsv" | git hash-object -w --stdin)"
    printf '100644 blob %s\tREADME.md\n' "$(printf '%s\n' "$readme" | git hash-object -w --stdin)"
  } | git mktree)
  new=$(printf 'Add test build %s from %s\n%s' "$file" "${commit:0:7}" "${APK_COMMIT_TRAILER:+$'\n'$APK_COMMIT_TRAILER}" | git commit-tree "$tree" -p "$base")
  git push origin "$new:refs/heads/$BRANCH" # fast-forward only: never rewrites the branch

  local url="https://github.com/$REPO_SLUG/raw/$BRANCH/$file" got="" i tmp
  tmp=$(mktemp)
  for i in 1 2 3 4 5 6; do
    curl -fsSL -o "$tmp" "$url" && got=$( (sha256sum "$tmp" 2>/dev/null || shasum -a 256 "$tmp") | cut -d' ' -f1)
    [ "$got" = "$sha" ] && break
    sleep $((i * 5))
  done
  rm -f "$tmp"
  [ "$got" = "$sha" ] || die "downloaded file does not match (got ${got:-nothing}); check $url"
  echo "Published and verified (SHA-256 $sha)"
  echo "$url"
}

render_readme() {
  cat <<'EOF'
# Android test builds: संपूर्ण चातुर्मास

**Test builds only.** Every APK here has placeholder content: no book text or scans yet.
They are signed with the Android debug key, so they install on your own phone but are not
releases and cannot go on the Play Store. Do not treat any of them as production-ready.

## Installing

Open the APK's download link on an Android phone, allow your browser to install unknown apps
if asked, then tap Install. A newer build installs as an update over an older one.

## Builds

Newest last. Check a download with `sha256sum <file>` (or `shasum -a 256` on a Mac).

| File | Version | versionCode | Source commit | Built (UTC) | Size (bytes) | SHA-256 |
|---|---|---|---|---|---|---|
EOF
  printf '%s\n' "$1" | while IFS=$'\t' read -r f v c s t z h; do
    printf '| [%s](%s) | %s | %s | `%s` | %s | %s | `%s` |\n' "$f" "$f" "$v" "$c" "$s" "$t" "$z" "$h"
  done
  cat <<'EOF'

Builds are made and uploaded with `scripts/apk-test-build.sh` in the source branch
(see `docs/apk-test-builds.md` there).
EOF
}

case "${1:-}" in
  build) build ;;
  publish) shift; publish "$@" ;;
  readme) shift; render_readme "$(cat "${1:?usage: readme <builds.tsv>}")" ;;
  *) die "usage: $0 build | publish <manifest.json>" ;;
esac
