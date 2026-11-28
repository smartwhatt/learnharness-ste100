#!/usr/bin/env bash
# Build the installable release archive from dist/.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p 'require("./dist/manifest.json").version')
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/ste100-writing"
cp -R dist "$stage/ste100-writing/dist"
cp LICENSE NOTICE "$stage/ste100-writing/"
mkdir -p dist-artifacts
rm -f "dist-artifacts/ste100-writing-$version.zip"
(cd "$stage" && zip -qr -X "$OLDPWD/dist-artifacts/ste100-writing-$version.zip" ste100-writing)
rm -rf "$stage"
trap - EXIT
echo "dist-artifacts/ste100-writing-$version.zip"
shasum -a 256 "dist-artifacts/ste100-writing-$version.zip"
