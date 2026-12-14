#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

: "${SNAPFLOW_DEVELOPMENT_MACHINE_ENROLLMENT_SECRET:?SNAPFLOW_DEVELOPMENT_MACHINE_ENROLLMENT_SECRET must be set (apps/snapflow/.env)}"

app_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
readonly app_root
workspace_root="$(cd -- "${app_root}/../.." && pwd -P)"
readonly workspace_root
readonly unit_file="${app_root}/internal/foundation/systemd/files/snapflow.service"
readonly unit_name="snapflow-development.service"
readonly snapflow="/opt/snapflow-development/current/bin/snapflow"
readonly edge_ca="${workspace_root}/.tmp/edge/tls/edge-server-ca.pem"
readonly secret_directory="/run/snapflow-development"
readonly secret_environment_file="${secret_directory}/enrollment.env"
readonly offered_vcpus=8
readonly offered_memory_gib=6
readonly offered_disk_gib=56
readonly skipped_settings='^(ExecStart|WorkingDirectory|StateDirectory|StateDirectoryMode|RuntimeDirectory|RuntimeDirectoryMode|RuntimeDirectoryPreserve|Restart|RestartSec|RestartForceExitStatus)='

properties=()
while IFS= read -r setting; do
	properties+=("--property=${setting}")
done < <(sed -n '/^\[Service\]/,/^\[/{/^[A-Za-z]/p}' "${unit_file}" | grep -Ev "${skipped_settings}")

optional_environment=()
if [[ -n "${SNAPFLOW_CHAIN_RPC_URL:-}" ]]; then
	optional_environment+=("--setenv=SNAPFLOW_CHAIN_RPC_URL=${SNAPFLOW_CHAIN_RPC_URL}")
fi
if [[ -n "${SNAPFLOW_TEMPLATE_MAX_UNUSED_AGE:-}" ]]; then
	optional_environment+=("--setenv=SNAPFLOW_TEMPLATE_MAX_UNUSED_AGE=${SNAPFLOW_TEMPLATE_MAX_UNUSED_AGE}")
fi
if [[ -n "${SNAPFLOW_TEMPLATE_POOL_SIZE:-}" ]]; then
	optional_environment+=("--setenv=SNAPFLOW_TEMPLATE_POOL_SIZE=${SNAPFLOW_TEMPLATE_POOL_SIZE}")
fi
if [[ -n "${SNAPFLOW_BUILDER_WORKSPACE_GIB:-}" ]]; then
	optional_environment+=("--setenv=SNAPFLOW_BUILDER_WORKSPACE_GIB=${SNAPFLOW_BUILDER_WORKSPACE_GIB}")
fi
if [[ -n "${SNAPFLOW_NETWORK_POOL_SIZE:-}" ]]; then
	optional_environment+=("--setenv=SNAPFLOW_NETWORK_POOL_SIZE=${SNAPFLOW_NETWORK_POOL_SIZE}")
fi

sudo install -d -m 0700 -o root -g root "${secret_directory}"
printf 'SNAPFLOW_DEVELOPMENT_MACHINE_ENROLLMENT_SECRET=%s\n' "${SNAPFLOW_DEVELOPMENT_MACHINE_ENROLLMENT_SECRET}" |
	sudo install -m 0600 -o root -g root /dev/stdin "${secret_environment_file}"

trap 'sudo systemctl stop "${unit_name}"' INT TERM

sudo systemd-run --unit="${unit_name}" --description="Snapflow Service (development)" \
	--collect --wait --pipe --quiet \
	"${properties[@]}" \
	--property=EnvironmentFile="${secret_environment_file}" \
	--setenv=SSL_CERT_FILE="${edge_ca}" \
	--setenv=SNAPFLOW_OFFERED_VCPUS="${offered_vcpus}" \
	--setenv=SNAPFLOW_OFFERED_MEMORY_GIB="${offered_memory_gib}" \
	--setenv=SNAPFLOW_OFFERED_DISK_GIB="${offered_disk_gib}" \
	--setenv=SNAPFLOW_LOG_LEVEL="${SNAPFLOW_LOG_LEVEL:-info}" \
	"${optional_environment[@]}" \
	"${snapflow}" daemon --profile development &
wait "$!"
