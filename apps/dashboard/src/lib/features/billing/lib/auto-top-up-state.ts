/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AutoTopUp,
	AutoTopUpFailure,
	AutoTopUpStatus,
	type PendingAutoTopUpChange,
	PendingAutoTopUpChangeKind,
} from '@snapflow/api-client';

export const AutoTopUpState = {
	Off: 'off',
	OffOnNewContract: 'off-on-new-contract',
	Confirming: 'confirming',
	On: 'on',
	Paused: 'paused',
	Failing: 'failing',
} as const;

export type AutoTopUpState =
	(typeof AutoTopUpState)[keyof typeof AutoTopUpState];

const STATUS_STATES = {
	[AutoTopUpStatus.On]: AutoTopUpState.On,
	[AutoTopUpStatus.Paused]: AutoTopUpState.Paused,
	[AutoTopUpStatus.Failing]: AutoTopUpState.Failing,
	[AutoTopUpStatus.Off]: AutoTopUpState.Off,
} as const satisfies Record<AutoTopUpStatus, AutoTopUpState>;

export const AUTO_TOP_UP_FAILURE_REASONS = {
	[AutoTopUpFailure.AllowanceTooLow]: 'The allowance is below one top-up.',
	[AutoTopUpFailure.BalanceTooLow]:
		'The funding wallet holds less USDC than one top-up.',
	[AutoTopUpFailure.RelayFeeAboveCap]:
		'Gas costs more than the relay fee allows right now.',
	[AutoTopUpFailure.Reverted]: 'The deposit router refused the top-up.',
	[AutoTopUpFailure.TransactionFailed]: 'The top-up transaction failed.',
} as const satisfies Record<AutoTopUpFailure, string>;

export const AUTO_TOP_UP_FAILURE_FIXES = {
	[AutoTopUpFailure.AllowanceTooLow]: 'Save auto top-up again to raise it.',
	[AutoTopUpFailure.BalanceTooLow]: 'Add USDC to the funding wallet.',
	[AutoTopUpFailure.RelayFeeAboveCap]: 'It retries once gas is cheaper.',
	[AutoTopUpFailure.Reverted]: 'Save auto top-up again or deposit by hand.',
	[AutoTopUpFailure.TransactionFailed]: 'It retries at the next top-up.',
} as const satisfies Record<AutoTopUpFailure, string>;

export function latestAutoTopUpChange(
	changes: readonly PendingAutoTopUpChange[] | undefined
): PendingAutoTopUpChange | null {
	return changes?.[0] ?? null;
}

export function autoTopUpState(
	autoTopUp: AutoTopUp,
	pending: PendingAutoTopUpChange | null
): AutoTopUpState {
	if (pending) return AutoTopUpState.Confirming;
	if (autoTopUp.status === AutoTopUpStatus.Off && autoTopUp.previousTerms) {
		return AutoTopUpState.OffOnNewContract;
	}
	return STATUS_STATES[autoTopUp.status];
}

export function pendingAutoTopUpLabel(
	change: PendingAutoTopUpChange | null
): string {
	return change?.kind === PendingAutoTopUpChangeKind.AutoTopUpDisabled
		? 'Turning off'
		: 'Confirming';
}
