#!/usr/bin/env bash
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

wait_for_systemd() {
	local state
	state="$(sudo systemctl is-system-running --wait)" && return 0
	[[ "$state" == "degraded" ]] || fail "systemd finished booting as ${state}; see journalctl -b"
	printf 'warning: systemd is degraded; failed units:\n' >&2
	systemctl --failed --no-legend --plain >&2
}

mount_machine_workloads() {
	local data_dir=/var/lib/snapflow-development
	local image="$data_dir/workloads.xfs"
	local mountpoint="$data_dir/workloads"

	if [[ ! -e "$image" ]]; then
		sudo truncate --size="$workloads_image_size" "$image"
		sudo mkfs.xfs -q -m reflink=1 "$image"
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
	chain_time="$(cast block latest --field timestamp --rpc-url "$local_chain_rpc_url")"
	now="$(date +%s)"
	if ((chain_time < now)); then
		cast rpc evm_setTime "$now" --rpc-url "$local_chain_rpc_url" >/dev/null
		cast rpc evm_mine --rpc-url "$local_chain_rpc_url" >/dev/null
	fi
}

wait_for_systemd
mount_machine_workloads
wait_for_docker
wait_for_openbao_proxy
sync_local_chain_clock
pnpm exec moon run contracts:deploy-local ||
	fail "deploying the local settlement contracts failed; rerun: pnpm exec moon run contracts:deploy-local"
bash .devcontainer/scripts/configure-node-runtime.sh
bash .devcontainer/scripts/verify-gpu-runtime.sh
