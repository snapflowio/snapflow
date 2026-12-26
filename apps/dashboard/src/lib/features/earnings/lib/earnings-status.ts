/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	EarningsPostingStatus,
	EarningsReductionReason,
	type HostPosting,
	type HostReduction,
	HostWithdrawalSource,
	PostingHeldReason,
	SanctionsStatus,
} from '@snapflow/api-client';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';
import type {
	StatusRingShape,
	StatusRingTone,
} from '#lib/components/ui/status/status-ring.svelte';
import {
	BLOCKED_BY_LAW_NOTE,
	LOCK_NOTE,
	OFFSET_NOTE,
	shortDate,
	UNLOCKED_NOTE,
	UNPAID_NOTE,
} from './earnings-copy.ts';

export interface EarningsStatus {
	label: string;
	shape: StatusRingShape;
	tone: StatusRingTone;
	live?: boolean;
	description: string | null;
}

export const EARNINGS_STATUS = {
	unpaid: {
		label: 'Unpaid',
		shape: 'half',
		tone: 'neutral',
		description: UNPAID_NOTE,
	},
	posting: {
		label: 'Posting',
		shape: 'half',
		tone: 'neutral',
		live: true,
		description: 'On its way to the payouts contract.',
	},
	postingFailed: {
		label: 'Posting failed',
		shape: 'alert',
		tone: 'warning',
		description: 'Snapflow retries the posting on its next run.',
	},
	locked: {
		label: 'Locked',
		shape: 'half',
		tone: 'neutral',
		description: LOCK_NOTE,
	},
	unlocked: {
		label: 'Unlocked',
		shape: 'most',
		tone: 'neutral',
		description: UNLOCKED_NOTE,
	},
	reduced: {
		label: 'Reduced',
		shape: 'cross',
		tone: 'warning',
		description:
			'Taken back from locked earnings, for example to refund a customer for work a machine did not deliver.',
	},
	reducing: {
		label: 'Pending',
		shape: 'half',
		tone: 'neutral',
		live: true,
		description: 'On its way to the payouts contract.',
	},
	carriedOver: {
		label: 'Partly carried over',
		shape: 'cross',
		tone: 'warning',
		description: OFFSET_NOTE,
	},
	blockedByLaw: {
		label: 'Blocked by law',
		shape: 'cross',
		tone: 'error',
		description: BLOCKED_BY_LAW_NOTE,
	},
} as const satisfies Record<string, EarningsStatus>;

export const HELD_STATUS = {
	[PostingHeldReason.NoPayoutPin]: {
		label: 'Held: payout wallet',
		shape: 'paused',
		tone: 'warning',
		description:
			'Posting waits until a machine registers your payout wallet on-chain.',
	},
	[PostingHeldReason.TaxFormRequired]: {
		label: 'Held: tax form',
		shape: 'paused',
		tone: 'warning',
		description: 'Posting waits until you send a tax form.',
	},
	[PostingHeldReason.SanctionsCase]: {
		label: 'Held: legal review',
		shape: 'paused',
		tone: 'error',
		description:
			'Payouts stopped while Snapflow checks your details. Snapflow emails you what it needs.',
	},
} as const satisfies Record<PostingHeldReason, EarningsStatus>;

export const WITHDRAWAL_SOURCE_STATUS = {
	[HostWithdrawalSource.Automatic]: {
		label: 'Paid out by Snapflow',
		shape: 'check',
		tone: 'success',
		description: null,
	},
	[HostWithdrawalSource.Self]: {
		label: 'Withdrawn from a wallet',
		shape: 'check',
		tone: 'success',
		description: null,
	},
} as const satisfies Record<HostWithdrawalSource, EarningsStatus>;

export const REDUCTION_REASON_LABEL = {
	[EarningsReductionReason.FailedSupply]: 'Machine did not deliver',
	[EarningsReductionReason.Fraud]: 'Fraud',
	[EarningsReductionReason.PaymentReversed]: 'Customer payment reversed',
	[EarningsReductionReason.MeteringError]: 'Metering error',
	[EarningsReductionReason.SanctionsBlock]: 'Blocked by law',
} as const satisfies Record<EarningsReductionReason, string>;

const POSTING_IN_FLIGHT: ReadonlySet<EarningsPostingStatus> = new Set([
	EarningsPostingStatus.Pending,
	EarningsPostingStatus.Sent,
]);

export function postingStatus(
	posting: Pick<HostPosting, 'status' | 'unlockAt'>,
	now: number
): EarningsStatus {
	if (POSTING_IN_FLIGHT.has(posting.status)) return EARNINGS_STATUS.posting;
	if (posting.status === EarningsPostingStatus.Failed) {
		return EARNINGS_STATUS.postingFailed;
	}
	if (Date.parse(posting.unlockAt) > now) {
		return {
			...EARNINGS_STATUS.locked,
			label: `Locked until ${shortDate(posting.unlockAt)}`,
		};
	}
	return EARNINGS_STATUS.unlocked;
}

export function reductionTakenMicroUsd(
	reduction: Pick<HostReduction, 'amountMicroUsd' | 'reducedMicroUsd'>
): string {
	return reduction.reducedMicroUsd ?? reduction.amountMicroUsd;
}

export function reductionStatus(
	reduction: Pick<
		HostReduction,
		'amountMicroUsd' | 'reducedMicroUsd' | 'settledAt'
	>
): EarningsStatus {
	if (reduction.settledAt === null || reduction.reducedMicroUsd === null) {
		return EARNINGS_STATUS.reducing;
	}
	return BigInt(reduction.reducedMicroUsd) < BigInt(reduction.amountMicroUsd)
		? EARNINGS_STATUS.carriedOver
		: EARNINGS_STATUS.reduced;
}

export function statusLabelProps(status: EarningsStatus) {
	return {
		label: status.label,
		shape: status.shape,
		tone: status.tone,
		live: status.live ?? false,
		description: status.description,
	};
}

const TONE_BADGE: Record<StatusRingTone, BadgeVariant> = {
	neutral: 'neutral',
	success: 'success',
	warning: 'warning',
	error: 'error',
};

export function statusBadgeVariant(status: EarningsStatus): BadgeVariant {
	return TONE_BADGE[status.tone];
}

export type WalletReadinessTone = 'success' | 'warning' | 'error';

export interface WalletReadiness {
	label: string;
	tone: WalletReadinessTone;
	description: string | null;
}

const WALLET_READINESS = {
	[SanctionsStatus.Clear]: {
		label: 'Ready',
		tone: 'success',
		description: 'Passed screening.',
	},
	[SanctionsStatus.Unchecked]: {
		label: 'Screening',
		tone: 'warning',
		description: 'Listings take rentals once screening passes.',
	},
	[SanctionsStatus.Possible]: {
		label: 'Under review',
		tone: 'warning',
		description:
			'Payouts stopped while Snapflow checks your details. Snapflow emails you what it needs.',
	},
	[SanctionsStatus.Strong]: {
		label: 'Cannot be used',
		tone: 'error',
		description: 'This wallet cannot be used for payouts. Listings are paused.',
	},
} as const satisfies Record<SanctionsStatus, WalletReadiness>;

const WALLET_SETUP_REQUIRED: WalletReadiness = {
	label: 'Setup required',
	tone: 'warning',
	description: 'Machines can be listed once a payout wallet is set.',
};

export function walletReadiness(
	status: SanctionsStatus | undefined
): WalletReadiness {
	return status ? WALLET_READINESS[status] : WALLET_SETUP_REQUIRED;
}
