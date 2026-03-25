#!/usr/bin/env bash
set -euo pipefail

APK="android/app/build/outputs/apk/release/app-release.apk"
REPO_ROOT="$(git rev-parse --show-toplevel)"
DATE=$(date +%Y.%m.%d)
COMMIT=$(git rev-parse HEAD)
COMMIT_SHORT=$(git rev-parse --short HEAD)

# Build the APK unless --skip-build is passed
if [[ "${1:-}" != "--skip-build" ]]; then
  echo "Building APK..."
  npm run build:apk
else
  echo "Skipping build (--skip-build)"
fi

if [ ! -f "$APK" ]; then
  echo "APK build failed — $APK not found."
  exit 1
fi

# Find next available tag for today (v2026.02.15, v2026.02.15.1, .2, …)
TAG="v${DATE}"
SEQ=0
while gh release view "$TAG" --repo m1ab0t/mia-expo &>/dev/null; do
  SEQ=$((SEQ + 1))
  TAG="v${DATE}.${SEQ}"
done

TITLE="Mia Mobile - $(date '+%b %d, %Y')${SEQ:+ ($SEQ)}"

echo "Creating release: $TAG ($COMMIT_SHORT)"
gh release create "$TAG" "$APK" \
  --repo m1ab0t/mia-expo \
  --target "$COMMIT" \
  --title "$TITLE" \
  --notes "Built from commit $COMMIT_SHORT"

echo "Done: $TAG"
