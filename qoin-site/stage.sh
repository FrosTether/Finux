#!/bin/bash
# Supply the lab directory from the verified LAB12 website bundle.
set -eu
release=$(realpath "${1:?Provide the LAB12 release directory}")
cd "$(dirname "$0")"
manifest="$PWD/lab/SHA256SUMS.txt"
(cd "$release"; sha256sum -c "$manifest")
while read -r hash file; do cp "$release/$file" lab/; done < "$manifest"
(cd lab; sha256sum -c SHA256SUMS.txt)
node --check site.js
