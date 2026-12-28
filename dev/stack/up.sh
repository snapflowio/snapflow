#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

source dev/stack/state.sh

readonly signal_exit_interrupt=130
readonly signal_exit_terminate=143
readonly signal_exit_hangup=129

service_pids=()

stop_services() {
	trap - EXIT INT TERM HUP
	printf 'Stopping the development stack\n'
	stop_stack "$stack_id"
	rm -f "$stack_id_file"
}

start_services() {
	moon run "$@" &
	service_pids+=("$!")
}

mkdir -p "$stack_state_dir"
exec {lock_fd}>>"$stack_lock_file"
if ! flock --nonblock "$lock_fd"; then
	printf 'error: the development stack is already running; stop it with Ctrl+C in its terminal or run: moon run dev-down\n' >&2
	exit 1
fi

previous="$(recorded_stack)"
if [[ -n "$previous" ]]; then
	printf 'Stopping services left over from the last run\n'
	stop_stack "$previous"
fi

stack_id="$(cat /proc/sys/kernel/random/uuid)"
export "$stack_marker=$stack_id"
printf '%s\n' "$stack_id" >"$stack_id_file"

trap stop_services EXIT
trap 'exit "$signal_exit_interrupt"' INT
trap 'exit "$signal_exit_terminate"' TERM
trap 'exit "$signal_exit_hangup"' HUP

bash dev/stack/prepare.sh
moon run contracts:deploy-local
start_services api:serve
bash dev/stack/wait-for-api.sh "${service_pids[0]}"
start_services snapshot-manager:serve edge:serve snapflow:serve dashboard:serve marketing:serve docs:serve
wait -n "${service_pids[@]}"
