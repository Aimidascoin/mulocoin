#!/bin/sh
# Vercel ignoreCommand (see vercel.json): exit 0 skips the build.
# Conservative: skip ONLY when every changed file is documentation
# (docs/** or BUILD_STATUS.md). Any doubt -> exit 1 (build proceeds).
BASE="${VERCEL_GIT_PREVIOUS_SHA:-}"
HEAD_SHA="${VERCEL_GIT_COMMIT_SHA:-HEAD}"

if [ -z "$BASE" ]; then
  exit 1
fi
if ! git cat-file -e "$BASE^{commit}" 2>/dev/null; then
  exit 1
fi

CHANGED=$(git diff --name-only "$BASE" "$HEAD_SHA" 2>/dev/null) || exit 1
if [ -z "$CHANGED" ]; then
  exit 0
fi

NON_DOCS=$(printf "%s\n" "$CHANGED" | grep -v '^docs/' | grep -v '^BUILD_STATUS.md$' | head -1 || true)
if [ -z "$NON_DOCS" ]; then
  echo "Docs-only commit, skipping Vercel build."
  exit 0
fi
exit 1
