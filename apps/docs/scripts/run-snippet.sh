#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

if [[ $# -ne 1 ]]; then
	echo "usage: moon run docs:run-snippet -- <snippet id>" >&2
	exit 64
fi

snippet="snippets/$1.ts"
if [[ ! -f "$snippet" ]]; then
	echo "no TypeScript snippet at apps/docs/$snippet" >&2
	exit 66
fi

if [[ -z "${NODE_EXTRA_CA_CERTS:-}" && -f "${SNAPFLOW_DEV_EDGE_CA_FILE:-}" ]]; then
	export NODE_EXTRA_CA_CERTS="$SNAPFLOW_DEV_EDGE_CA_FILE"
fi

exec tsx --env-file-if-exists=.env "$snippet"
