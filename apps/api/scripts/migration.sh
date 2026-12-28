#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

readonly mikro_orm_cli=../../node_modules/@mikro-orm/cli/cli.js
readonly data_source=../../dist/apps/api/migrations/data-source.mjs

action="${1:?usage: migration.sh <up|create|revert|check>}"
case "$action" in
up) arguments=(migration:up) ;;
create) arguments=(migration:create --path src/migrations) ;;
revert) arguments=(migration:down) ;;
check) arguments=(migration:check) ;;
*)
	printf 'error: unknown migration action %s; use up, create, revert or check\n' "$action" >&2
	exit 2
	;;
esac

exec node --env-file-if-exists=.env "$mikro_orm_cli" "${arguments[@]}" --config "$data_source"
