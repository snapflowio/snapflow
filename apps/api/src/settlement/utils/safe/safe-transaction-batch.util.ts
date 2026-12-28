/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Address, Hex } from 'viem';
import {
	SAFE_TRANSACTION_BUILDER_VERSION,
	type SafeTransactionBatch,
} from '../../dto/safe/safe-transaction-batch.dto';

const NO_VALUE = '0';

export interface SafeBatchCall {
	to: Address;
	data: Hex;
}

export function safeTransactionBatch(
	chainId: number,
	safe: Address,
	name: string,
	description: string,
	calls: readonly SafeBatchCall[],
	createdAt: Date
): SafeTransactionBatch {
	return {
		version: SAFE_TRANSACTION_BUILDER_VERSION,
		chainId: String(chainId),
		createdAt: createdAt.getTime(),
		meta: { name, description, createdFromSafeAddress: safe },
		transactions: calls.map(({ to, data }) => ({ to, value: NO_VALUE, data })),
	};
}
