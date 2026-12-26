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
	AutoTopUpStatus,
	type AutoTopUps,
	type PendingAutoTopUpChange,
} from '@snapflow/api-client';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import { formatDate } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import {
	AutoTopUpState,
	autoTopUpCoverageNote,
	autoTopUpFailureMessage,
	autoTopUpState,
	pendingAutoTopUpChange,
	pendingAutoTopUpLabel,
} from './auto-top-up-state.ts';
import { PAYMENT_OFF, type PaymentStatus, withNote } from './payment-status.ts';

export interface AutoTopUpRow {
	autoTopUp: AutoTopUp;
	state: AutoTopUpState;
	pending: PendingAutoTopUpChange | null;
	coverageNote: string | null;
	label: string;
}

const NEW_CONTRACT_INFO =
	'Snapflow moved to a new deposit router, so the paying wallet sets your last terms again.';
const NOT_ENABLED_INFO =
	'The terms are saved on chain, but Snapflow does not top up from this wallet until you turn it on.';
const CONFIRMING_INFO = 'Waiting for the transaction to confirm.';

export function payerLabel(autoTopUp: AutoTopUp): string {
	return autoTopUp.payerIsTeamWallet
		? 'team wallet'
		: shortAddress(autoTopUp.payerAddress);
}

export function autoTopUpStatus({
	autoTopUp,
	state,
	pending,
	coverageNote,
}: AutoTopUpRow): PaymentStatus {
	const { terms, topsUpBelow } = autoTopUp;
	switch (state) {
		case AutoTopUpState.Confirming:
			return {
				label: pendingAutoTopUpLabel(pending),
				shape: 'dashed',
				tone: 'neutral',
				live: true,
			};
		case AutoTopUpState.On:
			return {
				label:
					terms && topsUpBelow !== null
						? `On · ${formatUsd(terms.amount)} when below ${formatUsd(topsUpBelow)}`
						: 'On',
				shape: coverageNote ? 'alert' : 'check',
				tone: coverageNote ? 'warning' : 'success',
			};
		case AutoTopUpState.NotEnabled:
			return { label: 'Not turned on', shape: 'alert', tone: 'warning' };
		case AutoTopUpState.Paused:
			return { label: 'Paused by you', shape: 'paused', tone: 'warning' };
		case AutoTopUpState.Failing:
			return { label: 'Failing', shape: 'cross', tone: 'error' };
		case AutoTopUpState.OffOnNewContract:
			return {
				label: 'Off on the new contract',
				shape: 'alert',
				tone: 'warning',
			};
		case AutoTopUpState.Off:
			return PAYMENT_OFF;
	}
}

function topUpTimes(autoTopUp: AutoTopUp): string | undefined {
	const parts = [
		autoTopUp.lastTopUpAt
			? `Last top-up ${formatDate(autoTopUp.lastTopUpAt)}`
			: null,
		autoTopUp.nextTopUpAt
			? `next from ${formatDate(autoTopUp.nextTopUpAt)}`
			: null,
	].filter((part) => part !== null);
	return parts.length > 0 ? parts.join(' · ') : undefined;
}

export function autoTopUpInfo({
	autoTopUp,
	state,
	pending,
	coverageNote,
}: AutoTopUpRow): string | undefined {
	switch (state) {
		case AutoTopUpState.Confirming:
			return pending
				? `${CONFIRMING_INFO} Transaction ${pending.transactionHash}.`
				: CONFIRMING_INFO;
		case AutoTopUpState.Failing:
			return autoTopUp.failure
				? autoTopUpFailureMessage(autoTopUp.failure)
				: undefined;
		case AutoTopUpState.NotEnabled:
			return NOT_ENABLED_INFO;
		case AutoTopUpState.Paused:
			return autoTopUp.pausedAt
				? `Paused ${formatDate(autoTopUp.pausedAt)}. Changing the amount or the times a day also resumes it.`
				: undefined;
		case AutoTopUpState.OffOnNewContract:
			return NEW_CONTRACT_INFO;
		default:
			return withNote(coverageNote, topUpTimes(autoTopUp));
	}
}

export const AUTO_TOP_UP_CHANGE_LABELS = {
	[AutoTopUpState.Off]: 'Set up',
	[AutoTopUpState.OffOnNewContract]: 'Set up again',
	[AutoTopUpState.NotEnabled]: 'Change',
	[AutoTopUpState.Confirming]: 'Change',
	[AutoTopUpState.On]: 'Change',
	[AutoTopUpState.Paused]: 'Change',
	[AutoTopUpState.Failing]: 'Fix',
} as const satisfies Record<AutoTopUpState, string>;

function listedAutoTopUp(autoTopUp: AutoTopUp): boolean {
	return (
		autoTopUp.status !== AutoTopUpStatus.Off || autoTopUp.previousTerms !== null
	);
}

export function autoTopUpRows(
	{ items }: AutoTopUps,
	changes: readonly PendingAutoTopUpChange[] | undefined
): AutoTopUpRow[] {
	return items.filter(listedAutoTopUp).map((item) => {
		const pending = pendingAutoTopUpChange(changes, item.payerAddress);
		return {
			autoTopUp: item,
			pending,
			state: autoTopUpState(item, pending),
			coverageNote: autoTopUpCoverageNote(item.coverage),
			label: `Auto top-up · ${payerLabel(item)}`,
		};
	});
}
