#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail

local_chain_rpc_url=http://anvil:8545
openbao_proxy_url=http://127.0.0.1:8100
openbao_proxy_attempts=30
docker_daemon_attempts=30
workloads_image_size=96G
openbao_ca_export=.tmp/openbao/tunnel-client-ca.pem

fail() {
	printf 'error: %s\n' "$1" >&2
	exit 1
}

mount_machine_workloads() {
	local data_dir=/var/lib/snapflow-development
	local image="$data_dir/workloads.xfs"
	local partial="$image.partial"
	local mountpoint="$data_dir/workloads"

	if [[ ! -e "$image" ]]; then
		sudo rm -f "$partial"
		sudo truncate --size="$workloads_image_size" "$partial"
		sudo mkfs.xfs -q -m reflink=1 "$partial"
		sudo mv "$partial" "$image"
	fi
	sudo install -d "$mountpoint"
	if ! mountpoint -q "$mountpoint"; then
		sudo mount -o loop,noatime "$image" "$mountpoint"
	fi
	sudo fstrim "$mountpoint"

	local probe status=0
	probe="$(sudo mktemp -p "$mountpoint")"
	sudo cp --reflink=always "$probe" "$probe.clone" || status=$?
	sudo rm -f "$probe" "$probe.clone"
	((status == 0)) || fail "the workload disk at ${mountpoint} does not support reflinks"
}

wait_for_docker() {
	local attempt
	for ((attempt = 1; attempt <= docker_daemon_attempts; attempt++)); do
		docker info --format '{{.ServerVersion}}' >/dev/null 2>&1 && return 0
		sleep 1
	done
	fail "the Docker daemon inside the dev container did not start; see sudo journalctl -u docker"
}

wait_for_openbao_proxy() {
	curl --fail --silent --show-error \
		--retry "$openbao_proxy_attempts" --retry-delay 1 --retry-all-errors \
		--header 'X-Vault-Request: true' --output /dev/null \
		"$openbao_proxy_url/v1/auth/token/lookup-self" ||
		fail "the OpenBao proxy is not answering; run: docker compose -p snapflow_devcontainer logs openbao-proxy openbao-init"
	[[ -s "$openbao_ca_export" ]] ||
		fail "OpenBao did not export ${openbao_ca_export}; run: docker compose -p snapflow_devcontainer logs openbao-init"
}

sync_local_chain_clock() {
	local chain_time now
	chain_time="$(cast block latest --field timestamp --rpc-url "$local_chain_rpc_url")" ||
		fail "the local chain at ${local_chain_rpc_url} is not answering; run: docker compose -p snapflow_devcontainer up -d anvil"
	now="$(date +%s)"
	if ((chain_time < now)); then
		cast rpc evm_setTime "$now" --rpc-url "$local_chain_rpc_url" >/dev/null
		cast rpc evm_mine --rpc-url "$local_chain_rpc_url" >/dev/null
	fi
}

mount_machine_workloads
wait_for_docker
wait_for_openbao_proxy
sync_local_chain_clock
