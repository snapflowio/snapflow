#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

if (($# == 0)); then
	printf 'usage: moon run snapflow:cli -- <command> [flags], for example -- doctor --benchmark\n' >&2
	exit 2
fi

go_binary="$(command -v go)"
exec sudo env PATH="$(dirname "$go_binary"):$PATH" "$go_binary" run ./cmd/snapflow "$@" --profile development
