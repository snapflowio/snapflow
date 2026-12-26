#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

workspace_dir="${PWD%/}"
if [[ ! -w "$workspace_dir" ]]; then
	printf 'error: %s is not writable by uid %s; rebuild the devcontainer so UID/GID mapping can be applied\n' \
		"$workspace_dir" "$(id -u)" >&2
	exit 1
fi

install -d -m 0750 \
	"$GOBIN" \
	"$GOMODCACHE" \
	"$GOTMPDIR" \
	"$NPM_CONFIG_CACHE" \
	"$PNPM_STORE_PATH" \
	"$TMPDIR" \
	"$XDG_CACHE_HOME/go-build" \
	"$XDG_CACHE_HOME/snapflow"

go env -w GOBIN="$GOBIN" GOTMPDIR="$GOTMPDIR"
pnpm config set store-dir "$PNPM_STORE_PATH" --global

printf 'devcontainer provisioning complete for %s (uid=%s gid=%s)\n' \
	"$(id -un)" "$(id -u)" "$(id -g)"
