#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

# shellcheck disable=SC2034

readonly stack_state_dir=.tmp/dev-stack
readonly stack_lock_file="$stack_state_dir/lock"
readonly stack_id_file="$stack_state_dir/id"
readonly stack_marker=SNAPFLOW_DEV_STACK
readonly stack_stop_grace_seconds=15
readonly stack_stop_poll_seconds=0.5

marked_processes() {
	local id="$1" environ pid
	for environ in /proc/[0-9]*/environ; do
		pid="${environ#/proc/}"
		pid="${pid%/environ}"
		if [[ "$pid" != "$$" && "$pid" != "$BASHPID" ]] &&
			grep --quiet --null-data --line-regexp --fixed-strings "$stack_marker=$id" "$environ" 2>/dev/null; then
			printf '%s\n' "$pid"
		fi
	done
}

stop_stack() {
	local id="$1" deadline
	local -a running
	mapfile -t running < <(marked_processes "$id")
	if ((${#running[@]} == 0)); then
		return
	fi
	kill -TERM "${running[@]}" 2>/dev/null || true
	deadline=$((SECONDS + stack_stop_grace_seconds))
	while ((SECONDS < deadline)); do
		mapfile -t running < <(marked_processes "$id")
		if ((${#running[@]} == 0)); then
			return
		fi
		sleep "$stack_stop_poll_seconds"
	done
	kill -KILL "${running[@]}" 2>/dev/null || true
}

recorded_stack() {
	if [[ -f "$stack_id_file" ]]; then
		cat "$stack_id_file"
	fi
}
