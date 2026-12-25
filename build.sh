#!/bin/sh
# Builds sea.wasm from Blood into dist/.
set -eu
cd "$(dirname "$0")"
PATH="$HOME/.blood/bin:$PATH:/opt/homebrew/opt/lld@22/bin:/opt/homebrew/opt/lld/bin"
command -v blood >/dev/null || { echo "Blood is not installed (expected ~/.blood/bin/blood)"; exit 1; }
mkdir -p dist
(cd sea && blood check . && blood build sea --cdylib --opt 3 --target wasm32-unknown-unknown -o ../dist/sea.wasm)
# VERSION: one hash for all parts, so a browser never pairs an old page with a new sea.
v=$(cat dist/sea.wasm web/main.js web/index.html | shasum -a 256 | cut -c1-10)
sed "s/src=\"main\.js\"/src=\"main.js?v=$v\"/" web/index.html > dist/index.html
sed "s/fetch('sea\.wasm')/fetch('sea.wasm?v=$v')/" web/main.js > dist/main.js
