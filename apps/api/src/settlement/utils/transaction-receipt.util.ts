/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Hash,
	type PublicClient,
	type TransactionReceipt,
	TransactionReceiptNotFoundError,
} from 'viem';

export async function transactionReceipt(
	client: PublicClient,
	hash: Hash
): Promise<TransactionReceipt | null> {
	try {
		return await client.getTransactionReceipt({ hash });
	} catch (error) {
		if (error instanceof TransactionReceiptNotFoundError) return null;
		throw error;
	}
}

export async function receiptMinedBy(
	client: PublicClient,
	hash: Hash,
	blockNumber: bigint
): Promise<TransactionReceipt | null> {
	const receipt = await transactionReceipt(client, hash);
	return receipt === null || receipt.blockNumber > blockNumber ? null : receipt;
}
