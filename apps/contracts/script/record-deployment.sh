#!/usr/bin/env bash
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

set -euo pipefail
shopt -s inherit_errexit

readonly registry_dir="deployments"
readonly deployed_fields=(.supplierPayouts.address .escrow.address .router.address)
readonly empty_code="0x"

if [[ $# -ne 1 ]]; then
	echo "usage: record-deployment.sh <rpc-url-or-alias>" >&2
	exit 2
fi
readonly rpc_url="$1"

chain_id="$(cast chain-id --rpc-url "${rpc_url}")"
pending="${registry_dir}/${chain_id}.pending.json"
registry="${registry_dir}/${chain_id}.json"

if [[ ! -f "${pending}" ]]; then
	echo "No new settlement deployment to record for chain ${chain_id}"
	exit 0
fi

for field in "${deployed_fields[@]}"; do
	address="$(jq --exit-status --raw-output "${field}" "${pending}")"
	if [[ "$(cast code "${address}" --rpc-url "${rpc_url}")" == "${empty_code}" ]]; then
		echo "error: ${field} ${address} in ${pending} has no code on chain ${chain_id}; finish the broadcast with forge script --resume, then run this again" >&2
		exit 1
	fi
done

mv "${pending}" "${registry}"
echo "Recorded the settlement deployment for chain ${chain_id} in ${registry}"
