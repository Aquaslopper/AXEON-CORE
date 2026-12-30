#!/usr/bin/env bash
# Carry the sealed AGENTS.md into world checkouts, byte-for-byte.
# Usage: tools/dispatch.sh /path/to/world-checkout [/path/to/another ...]
set -euo pipefail

core="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
seal="$core/AGENTS.sha256"

# Never disperse a Core whose own seal is broken.
(cd "$core" && sha256sum -c "$seal" >/dev/null) || {
  echo "Refusing to dispatch: AGENTS.md does not match the seal." >&2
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
  if [ -f "$target" ] && ! cmp -s "$core/AGENTS.md" "$target"; then
    echo "Restoring altered core at $target" >&2
  fi
  cp "$core/AGENTS.md" "$target"
  cmp -s "$core/AGENTS.md" "$target"
  echo "Sealed core delivered: $target"
done
