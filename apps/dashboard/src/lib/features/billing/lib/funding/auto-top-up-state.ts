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
	AutoTopUpCoverage,
	AutoTopUpFailure,
	AutoTopUpStatus,
	type AutoTopUps,
	type PendingAutoTopUpChange,
	PendingAutoTopUpChangeKind,
} from '@snapflow/api-client';
import { sameAddress } from '#lib/features/wallet/lib/payment-wallet.ts';

export const AutoTopUpState = {
	Off: 'off',
	OffOnNewContract: 'off-on-new-contract',
	NotEnabled: 'not-enabled',
	Confirming: 'confirming',
	On: 'on',
	Paused: 'paused',
	Failing: 'failing',
} as const;

export type AutoTopUpState =
	(typeof AutoTopUpState)[keyof typeof AutoTopUpState];

const STATUS_STATES = {
	[AutoTopUpStatus.On]: AutoTopUpState.On,
	[AutoTopUpStatus.NotEnabled]: AutoTopUpState.NotEnabled,
	[AutoTopUpStatus.Paused]: AutoTopUpState.Paused,
	[AutoTopUpStatus.Failing]: AutoTopUpState.Failing,
	[AutoTopUpStatus.Off]: AutoTopUpState.Off,
} as const satisfies Record<AutoTopUpStatus, AutoTopUpState>;

const STATUS_PRIORITY = [
	AutoTopUpStatus.Failing,
	AutoTopUpStatus.On,
	AutoTopUpStatus.Paused,
	AutoTopUpStatus.NotEnabled,
	AutoTopUpStatus.Off,
] as const satisfies readonly AutoTopUpStatus[];

export const AUTO_TOP_UP_FAILURE_REASONS = {
	[AutoTopUpFailure.AllowanceTooLow]: 'The allowance is below one top-up.',
	[AutoTopUpFailure.BalanceTooLow]:
		'The paying wallet holds less USDC than one top-up.',
	[AutoTopUpFailure.NoDepositRoom]: 'The balance is at the deposit limit.',
	[AutoTopUpFailure.PayerSanctioned]:
		'This wallet cannot be used to pay Snapflow.',
	[AutoTopUpFailure.RelayFeeAboveCap]:
		'Gas costs more than the relay fee allows right now.',
	[AutoTopUpFailure.Reverted]: 'The deposit router refused the top-up.',
	[AutoTopUpFailure.TransactionFailed]: 'The top-up transaction failed.',
} as const satisfies Record<AutoTopUpFailure, string>;

export const AUTO_TOP_UP_FAILURE_FIXES = {
	[AutoTopUpFailure.AllowanceTooLow]: 'Save auto top-up again to raise it.',
	[AutoTopUpFailure.BalanceTooLow]: 'Add USDC to the paying wallet.',
	[AutoTopUpFailure.NoDepositRoom]:
		'It retries once part of the balance is spent.',
	[AutoTopUpFailure.PayerSanctioned]:
		'Turn it off and top up from another wallet.',
	[AutoTopUpFailure.RelayFeeAboveCap]: 'It retries once gas is cheaper.',
	[AutoTopUpFailure.Reverted]: 'Save auto top-up again or deposit by hand.',
	[AutoTopUpFailure.TransactionFailed]: 'It retries in a few minutes.',
} as const satisfies Record<AutoTopUpFailure, string>;

export function autoTopUpFailureMessage(failure: AutoTopUpFailure): string {
	return `${AUTO_TOP_UP_FAILURE_REASONS[failure]} ${AUTO_TOP_UP_FAILURE_FIXES[failure]}`;
}

export function autoTopUpCoverageNote(
	coverage: AutoTopUpCoverage | null
): string | null {
	return coverage === AutoTopUpCoverage.RateTooLow
		? 'Rentals cost more than these top-ups add. Raise the amount or allow more top-ups a day.'
		: null;
}

export function autoTopUpShortfall({ items }: AutoTopUps): string | null {
	const running = items.filter((item) => item.status === AutoTopUpStatus.On);
	if (running.some((item) => item.coverage === AutoTopUpCoverage.Covered)) {
		return null;
	}
	return autoTopUpCoverageNote(running[0]?.coverage ?? null);
}

export function pendingAutoTopUpChange(
	changes: readonly PendingAutoTopUpChange[] | undefined,
	payer: string
): PendingAutoTopUpChange | null {
	return (
		changes?.find((change) => sameAddress(change.payerAddress, payer)) ?? null
	);
}

export function autoTopUpMoved({ status, previousTerms }: AutoTopUp): boolean {
	return status === AutoTopUpStatus.Off && previousTerms !== null;
}

export function autoTopUpState(
	autoTopUp: AutoTopUp,
	pending: PendingAutoTopUpChange | null
): AutoTopUpState {
	if (pending) return AutoTopUpState.Confirming;
	if (autoTopUpMoved(autoTopUp)) return AutoTopUpState.OffOnNewContract;
	return STATUS_STATES[autoTopUp.status];
}

export function primaryAutoTopUp(
	items: readonly AutoTopUp[] | undefined
): AutoTopUp | null {
	for (const status of STATUS_PRIORITY) {
		const match = items?.find((item) => item.status === status);
		if (match) return match;
	}
	return null;
}

export function autoTopUpToFix(items: readonly AutoTopUp[]): AutoTopUp | null {
	return (
		items.find((item) => item.status === AutoTopUpStatus.Failing) ??
		items.find(autoTopUpMoved) ??
		items.find(
			(item) =>
				item.status === AutoTopUpStatus.On &&
				item.coverage === AutoTopUpCoverage.RateTooLow
		) ??
		null
	);
}

export function pendingAutoTopUpLabel(
	change: PendingAutoTopUpChange | null
): string {
	return change?.kind === PendingAutoTopUpChangeKind.AutoTopUpDisabled
		? 'Turning off'
		: 'Confirming';
}
