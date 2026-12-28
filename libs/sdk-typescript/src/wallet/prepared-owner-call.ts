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

import type { PreparedWalletTransaction } from '@snapflow/api-client';
import {
	SAFE_OWNER_THRESHOLD,
	type SafeCall,
	SafeOperation,
	safeL2Abi,
} from '@snapflow/contracts/safe';
import {
	type Address,
	type DecodeFunctionDataReturnType,
	decodeFunctionData,
	getAddress,
	isAddressEqual,
} from 'viem';
import { SnapflowWalletError } from '../errors/wallet-error';
import { preparedFeeBatch, refused } from './wallet-call';

export const OwnerFunction = {
	ADD: 'addOwnerWithThreshold',
	REMOVE: 'removeOwner',
} as const;

export type OwnerFunction = (typeof OwnerFunction)[keyof typeof OwnerFunction];

interface PreparedOwnerCall {
	call: SafeCall;
	owner: Address;
}

interface OwnerChange {
	functionName: OwnerFunction;
	owner: Address;
	threshold: bigint;
}

type DecodedSafeCall = DecodeFunctionDataReturnType<typeof safeL2Abi>;

function decodedSafeCall(
	data: SafeCall['data'],
	subject: string
): DecodedSafeCall {
	try {
		return decodeFunctionData({ abi: safeL2Abi, data });
	} catch (error) {
		throw new SnapflowWalletError(
			`${subject} is not a Safe call; nothing was signed`,
			undefined,
			error
		);
	}
}

function changedOwner(decoded: DecodedSafeCall, subject: string): OwnerChange {
	switch (decoded.functionName) {
		case OwnerFunction.ADD: {
			const [owner, threshold] = decoded.args;
			return { functionName: decoded.functionName, owner, threshold };
		}
		case OwnerFunction.REMOVE: {
			const [, owner, threshold] = decoded.args;
			return { functionName: decoded.functionName, owner, threshold };
		}
		default:
			throw refused(`${subject} calls ${decoded.functionName}`);
	}
}

export function preparedOwnerCall(
	prepared: PreparedWalletTransaction,
	expected: OwnerFunction,
	subject: string
): PreparedOwnerCall {
	const safe = getAddress(prepared.safeAddress);
	const [call, ...rest] = preparedFeeBatch(prepared).calls;
	if (
		!call ||
		rest.length > 0 ||
		call.operation !== SafeOperation.CALL ||
		!isAddressEqual(call.to, safe)
	) {
		throw refused(`${subject} is not one call on the Safe`);
	}
	const { functionName, owner, threshold } = changedOwner(
		decodedSafeCall(call.data, subject),
		subject
	);
	if (functionName !== expected) {
		throw refused(`${subject} calls ${functionName}`);
	}
	if (threshold !== SAFE_OWNER_THRESHOLD) {
		throw refused(`${subject} alters the threshold`);
	}
	return {
		call: {
			to: safe,
			value: 0n,
			data: call.data,
			operation: SafeOperation.CALL,
		},
		owner,
	};
}
