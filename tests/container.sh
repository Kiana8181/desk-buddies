#!/bin/sh
# Asks a running web container the questions that matter: sh tests/container.sh http://127.0.0.1:8080
set -eu
site=$1
head() { curl -s -o /dev/null -D - -H 'Accept-Encoding: gzip' "$site$1" | tr -d '\r'; }
expect() { head "$1" | grep -qi "$2" || { echo "FAILED: $1 should answer: $2"; head "$1"; exit 1; }; echo "ok  $1  $2"; }
expect / '^HTTP.* 200'
expect / '^content-security-policy: default-src'
expect /characters/rowan '^location: /characters/rowan/$'
expect /nobody/ '^HTTP.* 404'
expect /catalog/v1/catalog.json '^cache-control: no-cache'
expect /catalog/v1/catalog.json '^access-control-allow-origin: \*'
version=$(curl -s "$site/catalog/v1/catalog.json" | sed -E 's/.*"id":"rowan","version":"([^"]+)".*/\1/')
expect "/packs/rowan/$version/model.iki" '^cache-control: .*immutable'
expect "/packs/rowan/$version/model.iki" '^content-encoding: gzip'
if head "/packs/rowan/$version/none" | grep -qi immutable; then echo 'FAILED: an error is remembered for a year'; exit 1; fi
etag=$(head /catalog/v1/catalog.json | sed -n 's/^[Ee][Tt]ag: //p')
[ "$(curl -s -o /dev/null -w '%{http_code}' -H 'Accept-Encoding: gzip' -H "If-None-Match: $etag" "$site/catalog/v1/catalog.json")" = 304 ] && echo 'ok  an unchanged catalog is not sent again'
