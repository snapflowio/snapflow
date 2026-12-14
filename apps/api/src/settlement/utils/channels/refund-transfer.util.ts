/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Address,
	erc20Abi,
	isAddressEqual,
	parseEventLogs,
	type TransactionReceipt,
} from 'viem';

const TRANSFER_EVENT = 'Transfer';

const SUCCESSFUL_RECEIPT_STATUS = 'success';

export function usdcTransferred(
	receipt: Pick<TransactionReceipt, 'logs' | 'status'>,
	usdc: Address,
	transfer: Readonly<{ sender: Address; recipient: Address }>
): bigint {
	if (receipt.status !== SUCCESSFUL_RECEIPT_STATUS) return 0n;
	return parseEventLogs({
		abi: erc20Abi,
		eventName: TRANSFER_EVENT,
		logs: receipt.logs,
	})
		.filter(
			(log) =>
				isAddressEqual(log.address, usdc) &&
				isAddressEqual(log.args.from, transfer.sender) &&
				isAddressEqual(log.args.to, transfer.recipient)
		)
		.reduce((total, log) => total + log.args.value, 0n);
}
