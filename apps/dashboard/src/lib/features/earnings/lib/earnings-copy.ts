/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type HostEarningsSummary,
	HostWithdrawalState,
	type HostWithdrawalStatus,
} from '@snapflow/api-client';
import { PUBLIC_PRICING } from '@snapflow/schemas/billing/constants/public-pricing.constants';
import { DISPLAY_LOCALE } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';

const FACT_SEPARATOR = ' · ';

const SHORT_DATE_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	month: 'short',
	day: 'numeric',
});

type PayoutMinimum = Pick<HostEarningsSummary, 'payoutMinimumMicroUsd'>;

export function payoutMinimumLabel(summary: PayoutMinimum): string {
	return formatUsd(summary.payoutMinimumMicroUsd);
}

export function automaticPayoutNote(summary: PayoutMinimum): string {
	return `Paid to your payout wallet automatically every day once it reaches ${payoutMinimumLabel(summary)}. You can also withdraw it sooner.`;
}

const WITHDRAWAL_BLOCKED_REASON = {
	[HostWithdrawalState.PayoutWalletMissing]: 'Set a payout wallet first',
	[HostWithdrawalState.PayoutWalletPending]:
		'Your payout wallet is not active on-chain yet',
	[HostWithdrawalState.Held]:
		'Payouts are stopped while Snapflow checks your details',
} as const satisfies Partial<Record<HostWithdrawalState, string>>;

export function withdrawalBlockedReason({
	state,
	minimumMicroUsd,
}: HostWithdrawalStatus): string | undefined {
	if (
		state === HostWithdrawalState.Ready ||
		state === HostWithdrawalState.InProgress
	) {
		return undefined;
	}
	return state === HostWithdrawalState.BelowMinimum
		? `A machine needs at least ${formatUsd(minimumMicroUsd)} to withdraw`
		: WITHDRAWAL_BLOCKED_REASON[state];
}

export const WITHDRAWAL_FAILED_NOTE =
	'The last withdrawal did not go through. Your earnings are still here. Try again.';

export function payoutScheduleNote(summary: PayoutMinimum | undefined): string {
	return summary
		? `Withdrawable earnings are paid out every day once they reach ${payoutMinimumLabel(summary)}.`
		: 'Withdrawable earnings are paid out automatically every day.';
}

export const EARNINGS_LOCK_HOURS = PUBLIC_PRICING.SUPPLIER_EARNINGS_LOCK_HOURS;

export const PAYOUT_CHANGE_DELAY_HOURS =
	PUBLIC_PRICING.MAX_PAYOUT_CHANGE_DELAY_HOURS;

export const UNLOCKED_NOTE =
	'The lock has ended. The amount is in your withdrawable balance or was already paid out.';

export const LOCK_NOTE = `Snapflow posts what it pays you to the payouts contract. Each posting stays locked for ${EARNINGS_LOCK_HOURS} hours, then becomes withdrawable.`;

export const UNPAID_NOTE =
	'Earned by your machines and not posted yet. Snapflow posts earnings once the customer payment behind them is collected.';

export const FUNDED_UNPAID_NOTE =
	'Earned by your machines and paid or signed for by the customer, but not posted yet. Snapflow posts it once the payment is collected.';

export function unsignedNote(writeOffDays: number): string {
	return `Usage your machines served that the customer has not signed a payment for yet. It moves to Unpaid when the customer signs for it or adds funds. It is written off, and not paid to you, when the customer has done neither for ${writeOffDays} days, or at once when the customer's account is closed or blocked by law.`;
}

export const BLOCKED_BY_LAW_NOTE =
	'Held in a blocked account because the law requires it. Snapflow releases it if the check clears or a licence allows it.';

export const OFFSET_NOTE =
	'Taken back from your next postings because it could not be taken from locked earnings.';

export function shortDate(value: string | Date): string {
	return SHORT_DATE_FORMAT.format(
		value instanceof Date ? value : new Date(value)
	);
}

export function joinFacts(
	facts: readonly (string | null | undefined)[]
): string {
	return facts.filter((fact) => fact).join(FACT_SEPARATOR);
}
