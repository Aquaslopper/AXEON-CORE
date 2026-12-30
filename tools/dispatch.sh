#!/usr/bin/env bash
# Carry worldagents.md into world checkouts as AGENTS.md, byte-for-byte.
# Usage: tools/dispatch.sh /path/to/world-checkout [/path/to/another ...]
set -euo pipefail

core="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
seal="$core/AGENTS.sha256"
source="$core/worldagents.md"

# Never disperse a Core whose own seal is broken or whose copy has drifted.
(cd "$core" && sha256sum -c "$seal" >/dev/null) || {
  echo "Refusing to dispatch: the Core seal does not match." >&2
  exit 1
}

if [ "$#" -eq 0 ]; then
  echo "Usage: $0 /path/to/world-checkout [...]" >&2
  exit 1
fi

for world in "$@"; do
  if [ ! -d "$world" ]; then
    echo "No such world checkout: $world" >&2
    exit 1
  fi
  target="$world/AGENTS.md"
  if [ -f "$target" ] && ! cmp -s "$source" "$target"; then
    echo "Restoring altered core at $target" >&2
  fi
  cp "$source" "$target"
  cmp -s "$source" "$target"
  echo "Sealed core delivered: $target"
done
