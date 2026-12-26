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
import type { SafeCall } from '@snapflow/contracts/safe';
import { getAddress, isAddressEqual } from 'viem';
import { OwnerFunction, preparedOwnerCall } from './prepared-owner-call';
import { refused } from './wallet-call';

function expectedFunction(owner: TeamWalletOwner): OwnerFunction {
	switch (owner.status) {
		case TeamWalletOwnerStatus.PendingAdd:
			return OwnerFunction.ADD;
		case TeamWalletOwnerStatus.Active:
		case TeamWalletOwnerStatus.PendingRemoval:
			return OwnerFunction.REMOVE;
		case TeamWalletOwnerStatus.Removed:
			throw refused('This key was already removed');
	}
}

export function ownerChangeCall(
	prepared: PreparedWalletTransaction,
	owner: TeamWalletOwner
): SafeCall {
	const change = preparedOwnerCall(
		prepared,
		expectedFunction(owner),
		'The key change'
	);
	if (!isAddressEqual(change.owner, getAddress(owner.signerAddress))) {
		throw refused('Snapflow prepared a change for another key');
	}
	return change.call;
}
