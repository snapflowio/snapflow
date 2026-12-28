#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

fail() {
	printf 'error: %s\n' "$1" >&2
	exit 1
}

wait_for_systemd() {
	local state
	state="$(sudo systemctl is-system-running --wait)" && return 0
	[[ "$state" == "degraded" ]] || fail "systemd finished booting as ${state}; see journalctl -b"
	printf 'warning: systemd is degraded; failed units:\n' >&2
	systemctl --failed --no-legend --plain >&2
}

readonly hugepage_defrag_path=/sys/kernel/mm/transparent_hugepage/defrag
readonly hugepage_defrag_mode=defer

wait_for_systemd
printf '%s\n' "$hugepage_defrag_mode" | sudo tee "$hugepage_defrag_path" >/dev/null ||
	fail "setting ${hugepage_defrag_path} to ${hugepage_defrag_mode} failed"
bash dev/stack/prepare.sh
pnpm exec moon run contracts:deploy-local ||
	fail "deploying the local settlement contracts failed; rerun: pnpm exec moon run contracts:deploy-local"
bash .devcontainer/scripts/configure-node-runtime.sh
bash .devcontainer/scripts/verify-gpu-runtime.sh
