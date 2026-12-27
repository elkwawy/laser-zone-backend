#!/usr/bin/env bash
# Workaround for THIS VM only: Prisma's postinstall downloads engines from
# binaries.prisma.sh through Node, and that connection gets reset by the
# egress proxy. curl works fine, so fetch the same files with curl and put
# them where Prisma looks. On a normal machine `npm install` does this
# itself and this script is unnecessary.
set -euo pipefail
cd "$(dirname "$0")/.."

HASH=$(python3 -c "import json;print(json.load(open('node_modules/@prisma/engines-version/package.json'))['prisma']['enginesVersion'])")
TARGET=debian-openssl-3.0.x
BASE="https://binaries.prisma.sh/all_commits/$HASH/$TARGET"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

for f in schema-engine query-engine prisma-fmt libquery_engine.so.node; do
  echo "downloading $f"
  curl -sfL --retry 3 -o "$TMP/$f.gz" "$BASE/$f.gz"
  gzip -dkf "$TMP/$f.gz"
done

for dir in node_modules/@prisma/engines node_modules/prisma; do
  mkdir -p "$dir"
  cp "$TMP/schema-engine" "$dir/schema-engine-$TARGET"
  cp "$TMP/query-engine" "$dir/query-engine-$TARGET"
  cp "$TMP/prisma-fmt" "$dir/prisma-fmt-$TARGET"
  cp "$TMP/libquery_engine.so.node" "$dir/libquery_engine-$TARGET.so.node"
  chmod +x "$dir/schema-engine-$TARGET" "$dir/query-engine-$TARGET" "$dir/prisma-fmt-$TARGET"
done

# embedded-postgres also needs its postinstall symlink hydration if
# npm install was run with --ignore-scripts:
if [ -f node_modules/@embedded-postgres/linux-x64/scripts/hydrate-symlinks.js ]; then
  (cd node_modules/@embedded-postgres/linux-x64 && node scripts/hydrate-symlinks.js)
fi

echo "engines installed for $HASH ($TARGET)"
