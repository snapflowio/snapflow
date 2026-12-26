#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

readonly api_environment_file=apps/api/.env

if [[ -z "${API_URL:-}" && -f "$api_environment_file" ]]; then
	API_URL="$(sed -n 's/^API_URL=//p' "$api_environment_file")"
fi
: "${API_URL:?API_URL must be set in apps/api/.env}"
readonly health_url="${API_URL}/api/health"
readonly api_pid="${1:?the process id of api:serve is required}"
readonly poll_seconds=2

until curl --fail --silent --output /dev/null "$health_url"; do
	if ! kill -0 "$api_pid" 2>/dev/null; then
		printf 'error: api:serve exited before the API at %s became healthy; see its output above\n' "$health_url" >&2
		exit 1
	fi
	sleep "$poll_seconds"
done
printf 'The API is healthy at %s\n' "$API_URL"
