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

readonly payouts_constructor="constructor(address,(address,address,address,address),(uint64,uint64),uint128)"
readonly escrow_constructor="constructor(address,(address,address),(uint64,uint64,uint64),address,(uint128,uint128),(uint128,uint128))"
readonly router_constructor="constructor(address)"

chain_id="${CHAIN_ID:?set CHAIN_ID to 84532 or 8453}"
registry="deployments/${chain_id}.json"
case "$chain_id" in
84532)
	blockscout="https://base-sepolia.blockscout.com/api/"
	rpc=base_sepolia
	;;
8453)
	blockscout="https://base.blockscout.com/api/"
	rpc=base
	;;
*)
	printf 'error: unsupported CHAIN_ID %s\n' "$chain_id" >&2
	exit 1
	;;
esac

payouts="$(jq -r '.supplierPayouts.address' "$registry")"
escrow="$(jq -r '.escrow.address' "$registry")"
router="$(jq -r '.router.address' "$registry")"
mapfile -t payouts_args < <(jq -r '.supplierPayouts.constructorArgs |
	.token,
	"(\(.roles.admin),\(.roles.treasury),\(.roles.poster),\(.roles.guardian))",
	"(\(.windows.releaseDelay),\(.windows.payoutChangeDelay))",
	.postingLimitDaily' "$registry")
mapfile -t escrow_args < <(jq -r '.escrow.constructorArgs |
	.token,
	"(\(.roles.admin),\(.roles.guardian))",
	"(\(.windows.withdrawalDelay),\(.windows.claimWindow),\(.windows.signerThawPeriod))",
	.collector,
	"(\(.depositCaps.total),\(.depositCaps.perAccount))",
	"(\(.claimLimits.globalHourly),\(.claimLimits.customerHourly))"' "$registry")

declare -A encoded_args=(
	[payouts]="$(cast abi-encode "$payouts_constructor" "${payouts_args[@]}")"
	[escrow]="$(cast abi-encode "$escrow_constructor" "${escrow_args[@]}")"
	[router]="$(cast abi-encode "$router_constructor" "$escrow")"
)
declare -A addresses=([payouts]="$payouts" [escrow]="$escrow" [router]="$router")
declare -A sources=(
	[payouts]=src/SnapflowSupplierPayouts.sol:SnapflowSupplierPayouts
	[escrow]=src/SnapflowEscrow.sol:SnapflowEscrow
	[router]=src/SnapflowDepositRouter.sol:SnapflowDepositRouter
)
readonly contracts=(payouts escrow router)

for verifier in sourcify blockscout; do
	url_flag=()
	if [[ "$verifier" == blockscout ]]; then
		url_flag=(--verifier-url "$blockscout")
	fi
	for contract in "${contracts[@]}"; do
		forge verify-contract --chain "$chain_id" --verifier "$verifier" "${url_flag[@]}" \
			--constructor-args "${encoded_args[$contract]}" --watch "${addresses[$contract]}" "${sources[$contract]}"
	done
done

for contract in "${contracts[@]}"; do
	forge verify-bytecode --rpc-url "$rpc" --constructor-args "${encoded_args[$contract]}" \
		"${addresses[$contract]}" "${sources[$contract]}"
done
