#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

readonly reset_confirmation=remove-development-runtime

action="${1:?usage: release-development.sh <prepare|reset> [options]}"
shift
workspace_root="$(cd ../.. && pwd -P)"
state_home="${XDG_STATE_HOME:-$HOME/.local/state}"
arguments=(--workspace-root "$workspace_root" --release-state-home "$state_home")

case "$action" in
prepare) ;;
reset) arguments+=(--confirm "$reset_confirmation") ;;
*)
	printf 'error: unknown action %s; use prepare or reset\n' "$action" >&2
	exit 2
	;;
esac

exec go run ./cmd/snapflow-release development "$action" "${arguments[@]}" "$@"
