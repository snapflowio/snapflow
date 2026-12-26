#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail
shopt -s inherit_errexit

source dev/stack/state.sh

readonly local_chain_rpc_url=http://anvil:8545
readonly local_chain_id=31337
readonly api_env_file=apps/api/.env
readonly deployment_record="apps/contracts/deployments/${local_chain_id}.json"
readonly confirmation=reset

fail() {
	printf 'error: %s\n' "$1" >&2
	exit 1
}

confirm() {
	local answer
	printf 'This deletes every account, team, app and payment in the local database, flushes Redis and restarts the local chain from block 0.\n'
	read -r -p "Type ${confirmation} to continue: " answer
	[[ "$answer" == "$confirmation" ]] || fail "nothing was reset"
}

require_stopped_stack() {
	mkdir -p "$stack_state_dir"
	exec {lock_fd}>>"$stack_lock_file"
	flock --nonblock "$lock_fd" ||
		fail "the development stack is running; stop it with Ctrl+C in its terminal or run: moon run dev-down"
}

require_local_chain() {
	[[ "$(cast chain-id --rpc-url "$local_chain_rpc_url")" == "$local_chain_id" ]] ||
		fail "${local_chain_rpc_url} is not the local chain ${local_chain_id}"
}

reset_local_chain() {
	cast rpc anvil_reset --rpc-url "$local_chain_rpc_url" >/dev/null
	cast rpc evm_setTime "$(date +%s)" --rpc-url "$local_chain_rpc_url" >/dev/null
	cast rpc evm_mine --rpc-url "$local_chain_rpc_url" >/dev/null
	printf 'Restarted the local chain at block %s\n' "$(cast block-number --rpc-url "$local_chain_rpc_url")"
}

set_api_env() {
	local key="$1" value="$2"
	grep --quiet "^${key}=" "$api_env_file" || fail "${api_env_file} does not set ${key}"
	sed --in-place "s|^${key}=.*|${key}=${value}|" "$api_env_file"
}

record_settlement_env() {
	set_api_env SETTLEMENT_ESCROW_ADDRESS "$(jq --exit-status --raw-output '.escrow.address' "$deployment_record")"
	set_api_env SETTLEMENT_ESCROW_DEPLOYMENT_BLOCK "$(jq --exit-status --raw-output '.escrow.blockNumber' "$deployment_record")"
	set_api_env SETTLEMENT_SUPPLIER_PAYOUTS_ADDRESS "$(jq --exit-status --raw-output '.supplierPayouts.address' "$deployment_record")"
	set_api_env SETTLEMENT_SUPPLIER_PAYOUTS_DEPLOYMENT_BLOCK "$(jq --exit-status --raw-output '.supplierPayouts.blockNumber' "$deployment_record")"
	set_api_env SETTLEMENT_USDC_ADDRESS "$(jq --exit-status --raw-output '.escrow.constructorArgs.token' "$deployment_record")"
	set_api_env SETTLEMENT_DEPOSIT_ROUTER_ADDRESS "$(jq --exit-status --raw-output '.router.address' "$deployment_record")"
	set_api_env SETTLEMENT_RELAYER_ADDRESS "$(jq --exit-status --raw-output '.escrow.constructorArgs.roles.guardian' "$deployment_record")"
	printf 'Wrote the local settlement addresses from %s to %s\n' "$deployment_record" "$api_env_file"
}

[[ -f "$api_env_file" ]] || fail "${api_env_file} is missing"
require_stopped_stack
require_local_chain
confirm
moon run api:cli -- reset-local-database
reset_local_chain
moon run contracts:deploy-local
record_settlement_env
moon run api:migrate
printf 'The local database and chain are fresh; start the stack with: moon run dev\n'
