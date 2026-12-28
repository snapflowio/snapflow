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

readonly networks_dir=script/networks

usage() {
	printf 'usage: moon run contracts:deploy -- <local|base-sepolia|base>\n' >&2
	exit 2
}

load_network() {
	local file="$networks_dir/$1.env" key value
	[[ -f "$file" ]] || usage
	while IFS='=' read -r key value; do
		[[ -n "$key" ]] || continue
		export "$key=${!key:-$value}"
	done <"$file"
}

deploy_local() {
	local accounts safe
	mapfile -t accounts < <(cast rpc eth_accounts --rpc-url "$DEV_CHAIN_RPC_URL" | jq -r '.[]')
	LOCAL_FUNDED_ACCOUNTS="$(IFS=,; echo "${accounts[*]}")" \
		LOCAL_GUARDIAN="${accounts[1]}" PAYOUTS_TREASURY="${accounts[2]}" PAYOUTS_POSTER="${accounts[3]}" \
		forge script script/DeployLocal.s.sol \
		--rpc-url "$DEV_CHAIN_RPC_URL" --broadcast --unlocked --sender "${accounts[0]}"
	bash script/record-deployment.sh "$DEV_CHAIN_RPC_URL"
	safe="$(jq -r '.address' script/safe/safe-l2.json)"
	if [[ "$(cast code "$safe" --rpc-url "$DEV_CHAIN_RPC_URL")" != "0x" ]]; then
		printf 'SafeL2 is already deployed at %s\n' "$safe"
		return
	fi
	forge script script/DeployLocalSafe.s.sol \
		--rpc-url "$DEV_CHAIN_RPC_URL" --broadcast --unlocked --sender "${accounts[0]}"
}

signer_flags() {
	case "$DEPLOY_SIGNER" in
	keystore) printf '%s\n' --account "${ESCROW_DEPLOYER_ACCOUNT:?set ESCROW_DEPLOYER_ACCOUNT to the Foundry keystore name}" ;;
	ledger) printf '%s\n' --ledger --sender "${ESCROW_DEPLOYER:?set ESCROW_DEPLOYER to the Ledger deployer address}" ;;
	*)
		printf 'error: unknown DEPLOY_SIGNER %s\n' "$DEPLOY_SIGNER" >&2
		exit 2
		;;
	esac
}

deploy_remote() {
	local signer
	mapfile -t signer < <(signer_flags)
	forge script script/DeployEscrow.s.sol --rpc-url "$DEPLOY_RPC" \
		--broadcast --slow --verify --verifier sourcify "${signer[@]}"
	bash script/record-deployment.sh "$DEPLOY_RPC"
}

network="${1:-}"
[[ -n "$network" && $# -eq 1 ]] || usage
load_network "$network"

if [[ "$network" == local ]]; then
	deploy_local
else
	deploy_remote
fi
