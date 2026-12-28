#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail
shopt -s inherit_errexit

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

readonly local_chain_rpc_url=http://anvil:8545
readonly local_chain_id=31337
readonly deployment_record="deployments/${local_chain_id}.json"
readonly default_usdc=1000
readonly gas_ether=10
readonly usdc_decimals=6

usage() {
	printf 'usage: moon run contracts:fund-local -- <address> [usdc, default %s]\n' "$default_usdc" >&2
	exit 2
}

address="${1:-}"
usdc="${2:-$default_usdc}"
[[ "$address" =~ ^0x[0-9a-fA-F]{40}$ && "$usdc" =~ ^[0-9]+$ ]] || usage
[[ "$(cast chain-id --rpc-url "$local_chain_rpc_url")" == "$local_chain_id" ]] || {
	printf 'error: %s is not the local chain %s\n' "$local_chain_rpc_url" "$local_chain_id" >&2
	exit 1
}

token="$(jq --exit-status --raw-output '.escrow.constructorArgs.token' "$deployment_record")"
minter="$(cast rpc eth_accounts --rpc-url "$local_chain_rpc_url" | jq --exit-status --raw-output '.[0]')"
cast send "$token" 'mint(address,uint256)' "$address" "$(cast parse-units "$usdc" "$usdc_decimals")" \
	--rpc-url "$local_chain_rpc_url" --unlocked --from "$minter" >/dev/null
cast rpc anvil_setBalance "$address" "$(cast to-hex "$(cast to-wei "$gas_ether")")" --rpc-url "$local_chain_rpc_url" >/dev/null
balance="$(cast call "$token" 'balanceOf(address)(uint256)' "$address" --rpc-url "$local_chain_rpc_url")"
printf '%s holds %s USDC and %s ETH on the local chain; USDC token %s\n' "$address" \
	"$(cast format-units "${balance%% *}" "$usdc_decimals")" \
	"$(cast balance "$address" --ether --rpc-url "$local_chain_rpc_url")" "$token"
