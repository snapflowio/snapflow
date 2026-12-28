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
	type Address,
	concat,
	encodeFunctionData,
	type Hex,
	numberToHex,
	pad,
} from 'viem';
import { safeL2Abi } from '../generated/safe.abi';
import { WORD_BYTES } from './abi-encoding';
import {
	relayedSafeTransaction,
	type SafeCall,
	type SafeTransaction,
} from './transaction';

const APPROVED_HASH_SIGNATURE_TYPE = 1;
const NONCE_READ_BY_SAFE = 0n;

export function encodeSafeExecution(
	transaction: SafeTransaction,
	signatures: Hex
): Hex {
	return encodeFunctionData({
		abi: safeL2Abi,
		functionName: 'execTransaction',
		args: [
			transaction.to,
			transaction.value,
			transaction.data,
			transaction.operation,
			transaction.safeTxGas,
			transaction.baseGas,
			transaction.gasPrice,
			transaction.gasToken,
			transaction.refundReceiver,
			signatures,
		],
	});
}

function sendingOwnerSignature(owner: Address): Hex {
	return concat([
		pad(owner, { size: WORD_BYTES }),
		numberToHex(0, { size: WORD_BYTES }),
		numberToHex(APPROVED_HASH_SIGNATURE_TYPE, { size: 1 }),
	]);
}

export function encodeOwnerSafeExecution(call: SafeCall, owner: Address): Hex {
	return encodeSafeExecution(
		relayedSafeTransaction(call, NONCE_READ_BY_SAFE),
		sendingOwnerSignature(owner)
	);
}
