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
	type PreparedWalletTransaction,
	type TeamWalletOwner,
	TeamWalletOwnerStatus,
} from '@snapflow/api-client';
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
import { preparedFeeBatch } from './wallet-call';

const ADD_OWNER_FUNCTION = 'addOwnerWithThreshold';
const REMOVE_OWNER_FUNCTION = 'removeOwner';

type SafeOwnerCall = DecodeFunctionDataReturnType<typeof safeL2Abi>;

function refused(reason: string): SnapflowWalletError {
	return new SnapflowWalletError(`${reason}; nothing was signed`);
}

function expectedFunction(owner: TeamWalletOwner): string {
	switch (owner.status) {
		case TeamWalletOwnerStatus.PendingAdd:
			return ADD_OWNER_FUNCTION;
		case TeamWalletOwnerStatus.Active:
		case TeamWalletOwnerStatus.PendingRemoval:
			return REMOVE_OWNER_FUNCTION;
		case TeamWalletOwnerStatus.Removed:
			throw refused('This key was already removed');
	}
}

function decodedOwnerCall(data: SafeCall['data']): SafeOwnerCall {
	try {
		return decodeFunctionData({ abi: safeL2Abi, data });
	} catch (error) {
		throw new SnapflowWalletError(
			'The key change is not a Safe call; nothing was signed',
			undefined,
			error
		);
	}
}

function changedOwner(decoded: SafeOwnerCall): Address {
	if (decoded.functionName === ADD_OWNER_FUNCTION) {
		const [owner, threshold] = decoded.args;
		if (threshold !== SAFE_OWNER_THRESHOLD) {
			throw refused('The key change alters the threshold');
		}
		return owner;
	}
	if (decoded.functionName === REMOVE_OWNER_FUNCTION) {
		const [, owner, threshold] = decoded.args;
		if (threshold !== SAFE_OWNER_THRESHOLD) {
			throw refused('The key change alters the threshold');
		}
		return owner;
	}
	throw refused(`The key change calls ${decoded.functionName}`);
}

export function ownerChangeCall(
	prepared: PreparedWalletTransaction,
	owner: TeamWalletOwner
): SafeCall {
	const safe = getAddress(prepared.safeAddress);
	const [call, ...rest] = preparedFeeBatch(prepared).calls;
	if (
		!call ||
		rest.length > 0 ||
		call.operation !== SafeOperation.CALL ||
		!isAddressEqual(call.to, safe)
	) {
		throw refused('The key change is not one call on the Safe');
	}
	const decoded = decodedOwnerCall(call.data);
	if (decoded.functionName !== expectedFunction(owner)) {
		throw refused(`The key change calls ${decoded.functionName}`);
	}
	if (!isAddressEqual(changedOwner(decoded), getAddress(owner.signerAddress))) {
		throw refused('Snapflow prepared a change for another key');
	}
	return {
		to: safe,
		value: 0n,
		data: call.data,
		operation: SafeOperation.CALL,
	};
}
