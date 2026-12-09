/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { TypedDataToPrimitiveTypes } from 'abitype';
import { type Address, type Hex, hashTypedData, zeroAddress } from 'viem';

export const SafeOperation = {
	CALL: 0,
	DELEGATE_CALL: 1,
} as const;

export type SafeOperation = (typeof SafeOperation)[keyof typeof SafeOperation];

export const SAFE_OPERATIONS: readonly SafeOperation[] =
	Object.values(SafeOperation);

export function isSafeOperation(value: number): value is SafeOperation {
	return SAFE_OPERATIONS.some((operation) => operation === value);
}

export const safeTransactionTypes = {
	SafeTx: [
		{ name: 'to', type: 'address' },
		{ name: 'value', type: 'uint256' },
		{ name: 'data', type: 'bytes' },
		{ name: 'operation', type: 'uint8' },
		{ name: 'safeTxGas', type: 'uint256' },
		{ name: 'baseGas', type: 'uint256' },
		{ name: 'gasPrice', type: 'uint256' },
		{ name: 'gasToken', type: 'address' },
		{ name: 'refundReceiver', type: 'address' },
		{ name: 'nonce', type: 'uint256' },
	],
} as const;

export type SafeTransaction = TypedDataToPrimitiveTypes<
	typeof safeTransactionTypes
>['SafeTx'];

export type SafeCall = Pick<
	SafeTransaction,
	'to' | 'value' | 'data' | 'operation'
>;

export type SafeOperationCall = Omit<SafeCall, 'operation'> & {
	operation: SafeOperation;
};

export type BatchedCall = Omit<SafeCall, 'operation'>;

export function relayedSafeTransaction(
	call: SafeCall,
	nonce: bigint
): SafeTransaction {
	return {
		...call,
		safeTxGas: 0n,
		baseGas: 0n,
		gasPrice: 0n,
		gasToken: zeroAddress,
		refundReceiver: zeroAddress,
		nonce,
	};
}

export function safeTransactionTypedData(
	chainId: number,
	safe: Address,
	transaction: SafeTransaction
) {
	return {
		domain: { chainId, verifyingContract: safe },
		types: safeTransactionTypes,
		primaryType: 'SafeTx',
		message: transaction,
	} as const;
}

export function hashSafeTransaction(
	chainId: number,
	safe: Address,
	transaction: SafeTransaction
): Hex {
	return hashTypedData(safeTransactionTypedData(chainId, safe, transaction));
}
