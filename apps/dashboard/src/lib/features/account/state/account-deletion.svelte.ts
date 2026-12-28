/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AccountDeletionBlockers } from '@snapflow/api-client';
import { isAddress } from 'viem';

const INVALID_DESTINATION = 'Enter a wallet address that starts with 0x.';
const DESTINATION_REQUIRED = 'Enter the wallet to withdraw to';
const FORFEIT_REQUIRED = 'Tick the box to give up the remaining balance';

export class AccountDeletionChoice {
	readonly blockers: AccountDeletionBlockers;
	forfeitAccepted = $state(false);
	destination = $state('');

	readonly #trimmedDestination = $derived(this.destination.trim());
	readonly destinationError = $derived(
		this.#trimmedDestination === '' || isAddress(this.#trimmedDestination)
			? null
			: INVALID_DESTINATION
	);

	constructor(blockers: AccountDeletionBlockers) {
		this.blockers = blockers;
	}

	get destinationAddress(): string {
		return this.#trimmedDestination;
	}

	readonly withdrawBlockedReason = (): string | null => {
		if (this.#trimmedDestination === '') return DESTINATION_REQUIRED;
		return this.destinationError;
	};

	readonly forfeitBlockedReason = (): string | null =>
		this.forfeitAccepted ? null : FORFEIT_REQUIRED;
}
