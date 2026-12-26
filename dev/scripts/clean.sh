#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

mapfile -d '' entries < <(
  find . \( -path ./.git -o -path ./reference -o -path ./references -o -path ./.pnpm-store -o -path ./.moon/cache -o -path ./.tmp \) -prune -o \
    -type d \( -name node_modules -o -name .vite -o -name dist -o -name __pycache__ \) -print0 -prune -o \
    -type f \( -name '*.tsbuildinfo' -o -name 'vite.config.*.timestamp*' \
      -o -name '*.test' -o -name .DS_Store -o -name Thumbs.db -o -name '._*' \) -print0
)
for path in ./bin ./tmp ./core ./.pnpm-store ./.moon/cache; do
  if [[ -e "$path" ]]; then entries+=("$path"); fi
done
if ((${#entries[@]} == 0)); then
  echo "Nothing to clean."
  exit 0
fi
printf '%s\n' "${entries[@]}" | sort
read -r -p "Delete these ${#entries[@]} entries? (y/N) " reply
if [[ "$reply" != [yY] ]]; then
  echo "Nothing was deleted."
  exit 0
fi
rm -rf -- "${entries[@]}"
