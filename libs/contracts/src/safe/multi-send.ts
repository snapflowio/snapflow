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

import {
	concat,
	decodeFunctionData,
	encodeFunctionData,
	encodePacked,
	getAddress,
	type Hex,
	hexToBigInt,
	hexToNumber,
	isAddressEqual,
	size,
	slice,
} from 'viem';
import {
	multiSendCallOnlyAbi,
	multiSendCallOnlyAddress,
} from '../generated/safe.abi.js';
import { ADDRESS_BYTES, WORD_BYTES } from './abi-encoding.js';
import {
	type BatchedCall,
	isSafeOperation,
	type SafeCall,
	SafeOperation,
	type SafeOperationCall,
} from './transaction.js';

const OPERATION_BYTES = 1;
const CALL_HEADER_BYTES = OPERATION_BYTES + ADDRESS_BYTES + 2 * WORD_BYTES;

export function encodeMultiSend(calls: readonly BatchedCall[]): Hex {
	return encodeFunctionData({
		abi: multiSendCallOnlyAbi,
		functionName: 'multiSend',
		args: [
			concat(
				calls.map(({ to, value, data }) =>
					encodePacked(
						['uint8', 'address', 'uint256', 'uint256', 'bytes'],
						[SafeOperation.CALL, to, value, BigInt(size(data)), data]
					)
				)
			),
		],
	});
}

export function decodeMultiSendTransactions(
	transactions: Hex
): SafeOperationCall[] {
	const calls: SafeOperationCall[] = [];
	const total = size(transactions);
	let offset = 0;
	while (offset < total) {
		if (offset + CALL_HEADER_BYTES > total) {
			throw new Error('MultiSend transactions end inside a call header');
		}
		const operation = hexToNumber(
			slice(transactions, offset, offset + OPERATION_BYTES, { strict: true })
		);
		if (!isSafeOperation(operation)) {
			throw new Error(`MultiSend call has unknown operation ${operation}`);
		}
		const toStart = offset + OPERATION_BYTES;
		const valueStart = toStart + ADDRESS_BYTES;
		const lengthStart = valueStart + WORD_BYTES;
		const dataStart = lengthStart + WORD_BYTES;
		const dataLength = Number(
			hexToBigInt(slice(transactions, lengthStart, dataStart, { strict: true }))
		);
		const dataEnd = dataStart + dataLength;
		if (dataEnd > total) {
			throw new Error('MultiSend call data runs past the transactions');
		}
		calls.push({
			operation,
			to: getAddress(
				slice(transactions, toStart, valueStart, { strict: true })
			),
			value: hexToBigInt(
				slice(transactions, valueStart, lengthStart, { strict: true })
			),
			data:
				dataLength === 0
					? '0x'
					: slice(transactions, dataStart, dataEnd, { strict: true }),
		});
		offset = dataEnd;
	}
	return calls;
}

export function safeCallBatch(call: SafeCall): SafeOperationCall[] {
	if (call.operation === SafeOperation.CALL) {
		return [{ ...call, operation: SafeOperation.CALL }];
	}
	if (!isAddressEqual(call.to, multiSendCallOnlyAddress)) {
		throw new Error('Delegate calls only reach MultiSendCallOnly');
	}
	const { args } = decodeFunctionData({
		abi: multiSendCallOnlyAbi,
		data: call.data,
	});
	return decodeMultiSendTransactions(args[0]);
}

export function batchedSafeCall(
	calls: readonly BatchedCall[]
): SafeOperationCall {
	const [only] = calls;
	if (calls.length === 1 && only) {
		return { ...only, operation: SafeOperation.CALL };
	}
	return {
		to: multiSendCallOnlyAddress,
		value: 0n,
		data: encodeMultiSend(calls),
		operation: SafeOperation.DELEGATE_CALL,
	};
}
