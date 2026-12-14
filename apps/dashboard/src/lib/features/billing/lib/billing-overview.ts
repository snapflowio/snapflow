/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AutomaticPaymentsGap,
	AutoTopUpStatus,
	type AutoTopUps,
	type BillingOverview,
	type EscrowAccount,
	EscrowSignerStatus,
	type VoucherDelegation,
	VoucherLimit,
} from '@snapflow/api-client';
import {
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
} from '@snapflow/schemas/common/constants/time.constants';
import { SUPPORT_HREF } from '#lib/config/support.ts';
import { AttentionSeverity } from '#lib/features/home/lib/attention-item.ts';
import { FundingDialog } from '#lib/routing/funding-dialog.ts';
import {
	DurationStyle,
	formatDate,
	formatDateTime,
	formatDuration,
} from '#lib/utils/format.ts';
import { formatHourlyPrice, formatUsd } from '#lib/utils/usd.ts';
import {
	autoTopUpFailureMessage,
	primaryAutoTopUp,
} from './auto-top-up-state.ts';
import { fundingDialogHref } from './funding-dialog-link.ts';
import { signerBudgetLow, signerSpentLabel } from './signer-budget.ts';

const SIGNER_EXPIRY_WARNING_DAYS = 3;
const START_RUNWAY_SECONDS = SECONDS_PER_HOUR;
const SIGNER_EXPIRY_WARNING_SECONDS =
	SIGNER_EXPIRY_WARNING_DAYS * SECONDS_PER_DAY;

type SignerGrant = NonNullable<VoucherDelegation['delegatedSigner']>;

export const BillingFix = {
	Funding: 'funding',
	SignerLimit: 'signer-limit',
	Signer: 'signer',
	AutoTopUp: 'auto-top-up',
	AutoTopUpAgain: 'auto-top-up-again',
	SpendLimits: 'spend-limits',
	Support: 'support',
} as const;

export type BillingFix = (typeof BillingFix)[keyof typeof BillingFix];

export const BILLING_FIX_LABELS = {
	[BillingFix.Funding]: 'Add funds',
	[BillingFix.SignerLimit]: 'Raise limit',
	[BillingFix.Signer]: 'Turn on payments',
	[BillingFix.AutoTopUp]: 'Check auto top-up',
	[BillingFix.AutoTopUpAgain]: 'Set up again',
	[BillingFix.SpendLimits]: 'Spend limits',
	[BillingFix.Support]: 'Contact support',
} as const satisfies Record<BillingFix, string>;

export const BillingNoticeId = {
	Frozen: 'billing-frozen',
	ComputeStopped: 'billing-compute-stopped',
	FundsExhausted: 'billing-funds-exhausted',
	StartRunway: 'billing-start-runway',
	StartsRestricted: 'billing-starts-restricted',
	AutomaticPayments: 'billing-automatic-payments',
	AutoTopUpFailing: 'billing-auto-top-up-failing',
	AutoTopUpOff: 'billing-auto-top-up-off',
	MonthlyBudget: 'billing-monthly-budget',
	LowRunway: 'billing-low-runway',
	SignerBudget: 'billing-signer-budget',
	SignerExpiring: 'billing-signer-expiring',
} as const;

export type BillingNoticeId =
	(typeof BillingNoticeId)[keyof typeof BillingNoticeId];

const FIX_DIALOGS = {
	[BillingFix.Funding]: FundingDialog.Deposit,
	[BillingFix.SignerLimit]: FundingDialog.SignerLimit,
	[BillingFix.Signer]: FundingDialog.AutomaticPayments,
	[BillingFix.AutoTopUp]: FundingDialog.AutoTopUp,
	[BillingFix.AutoTopUpAgain]: FundingDialog.AutoTopUp,
	[BillingFix.SpendLimits]: FundingDialog.SpendLimits,
} as const satisfies Record<Exclude<BillingFix, 'support'>, FundingDialog>;

export function billingFixHref(fix: BillingFix): string {
	return fix === BillingFix.Support
		? SUPPORT_HREF
		: fundingDialogHref(FIX_DIALOGS[fix]);
}

type BillingNoticeSeverity = Exclude<
	AttentionSeverity,
	typeof AttentionSeverity.Setup
>;

function notice<const Tone extends 'info' | 'warning' | 'error'>(
	id: BillingNoticeId,
	tone: Tone,
	severity: BillingNoticeSeverity,
	title: string,
	description: string,
	fix: BillingFix
) {
	return { id, tone, severity, title, description, fix } as const;
}

export type BillingNotice = ReturnType<typeof notice>;

export function monthlySpendLimitLabel(
	overview: BillingOverview | undefined
): string | null {
	const limit = overview?.month.limitMicroUsd;
	if (!overview || limit === undefined) return null;
	return `${formatUsd(overview.month.actualMicroUsd)} of the ${formatUsd(limit)} monthly limit spent`;
}

function withMonthlyLimit(
	description: string,
	overview: BillingOverview | undefined
): string {
	const limit = monthlySpendLimitLabel(overview);
	return limit ? `${description} ${limit}.` : description;
}

export interface BillingAttentionSources {
	overview: BillingOverview | undefined;
	delegation: VoucherDelegation | undefined;
	autoTopUps: AutoTopUps | undefined;
	account?: EscrowAccount | undefined;
}

const AUTO_TOP_UP_ADVICE = {
	[AutoTopUpStatus.Off]: 'Deposit more USDC or turn on auto top-up.',
	[AutoTopUpStatus.NotEnabled]: 'Deposit more USDC or turn on auto top-up.',
	[AutoTopUpStatus.On]: 'Deposit more USDC or raise the top-up amount.',
	[AutoTopUpStatus.Paused]: 'Deposit more USDC or resume auto top-up.',
	[AutoTopUpStatus.Failing]: 'Auto top-up is failing, so deposit by hand.',
} as const satisfies Record<AutoTopUpStatus, string>;

const UNKNOWN_TOP_UP_ADVICE = 'Deposit more USDC.';

function refillAdvice(autoTopUps: AutoTopUps | undefined): string {
	if (!autoTopUps) return UNKNOWN_TOP_UP_ADVICE;
	const primary = primaryAutoTopUp(autoTopUps.items);
	return AUTO_TOP_UP_ADVICE[primary?.status ?? AutoTopUpStatus.Off];
}

export function runwaySecondsOf(
	runwaySeconds: string | null | undefined
): number | null {
	if (runwaySeconds === null || runwaySeconds === undefined) return null;
	const seconds = Math.floor(Number(runwaySeconds));
	return Number.isFinite(seconds) ? seconds : null;
}

export function formatRunway(runwaySeconds: string | null | undefined) {
	const seconds = runwaySecondsOf(runwaySeconds);
	return seconds === null ? null : formatDuration(seconds, DurationStyle.Long);
}

function frozenNotice(
	account: EscrowAccount | undefined
): BillingNotice | null {
	if (!account?.blockedAt) return null;
	return notice(
		BillingNoticeId.Frozen,
		'error',
		AttentionSeverity.Blocking,
		account.blockedUntil
			? `Team wallet frozen until ${formatDate(account.blockedUntil)}`
			: 'Team wallet frozen',
		'Deposits and new sandboxes are blocked. Held funds are never seized.',
		BillingFix.Support
	);
}

function outOfFundsNotice(
	overview: BillingOverview | undefined,
	autoTopUps: AutoTopUps | undefined
): BillingNotice | null {
	if (!overview) return null;
	const { funding } = overview;
	if (funding.computeStoppedAt) {
		return notice(
			BillingNoticeId.ComputeStopped,
			'error',
			AttentionSeverity.Blocking,
			`Compute stopped on ${formatDateTime(funding.computeStoppedAt)}`,
			funding.archivesDeleteAt
				? `Sandboxes are archived and deleted on ${formatDate(funding.archivesDeleteAt)} unless you deposit.`
				: 'Every sandbox was archived. Deposit to start them again.',
			BillingFix.Funding
		);
	}
	if (overview.admissionBlockers.includes('funding_exhausted')) {
		return notice(
			BillingNoticeId.FundsExhausted,
			'error',
			AttentionSeverity.Blocking,
			'Funds are exhausted',
			'Sandboxes are paused until you deposit more USDC.',
			BillingFix.Funding
		);
	}
	const runway = runwaySecondsOf(funding.runwaySeconds);
	if (runway !== null && runway < START_RUNWAY_SECONDS) {
		return notice(
			BillingNoticeId.StartRunway,
			'error',
			AttentionSeverity.Action,
			'Less than an hour of funds left',
			refillAdvice(autoTopUps),
			BillingFix.Funding
		);
	}
	if (funding.state === 'restricted') {
		return notice(
			BillingNoticeId.StartsRestricted,
			'error',
			AttentionSeverity.Action,
			'New sandbox starts are blocked',
			withMonthlyLimit(
				'Funds or a spend limit ran out, or automatic payments are off.',
				overview
			),
			BillingFix.SpendLimits
		);
	}
	return null;
}

const REPLACEABLE_SIGNER_STATUSES: ReadonlySet<EscrowSignerStatus> = new Set([
	EscrowSignerStatus.Revocable,
	EscrowSignerStatus.Revoked,
	EscrowSignerStatus.Expired,
]);

export function signerReplaceable(status: EscrowSignerStatus | null): boolean {
	return status !== null && REPLACEABLE_SIGNER_STATUSES.has(status);
}

export function automaticPaymentsAuthorizable(
	delegation: VoucherDelegation
): boolean {
	const grant = delegation.delegatedSigner;
	return grant === null || signerReplaceable(grant.status);
}

function secondsUntilExpiry(delegation: VoucherDelegation, grant: SignerGrant) {
	const expiresAt =
		new Date(grant.expiresAt).getTime() / MILLISECONDS_PER_SECOND;
	return expiresAt - Number(delegation.chainNowSeconds);
}

export const PAYMENT_HOLD_COPY = {
	[VoucherLimit.SignerMissing]: {
		title: 'Automatic payments are off',
		paused: 'automatic payments are off',
		fix: BillingFix.Signer,
	},
	[VoucherLimit.SignerRevoked]: {
		title: 'Automatic payments were revoked',
		paused: 'automatic payments were revoked',
		fix: BillingFix.Signer,
	},
	[VoucherLimit.SignerThawing]: {
		title: 'Automatic payments are stopping',
		paused: 'automatic payments are stopping',
		fix: BillingFix.Signer,
	},
	[VoucherLimit.SignerExpired]: {
		title: 'Automatic payments expired',
		paused: 'automatic payments expired',
		fix: BillingFix.Signer,
	},
	[VoucherLimit.SignerScope]: {
		title: 'Automatic payments do not cover the marketplace fee',
		paused: 'automatic payments do not cover this host',
		fix: BillingFix.Signer,
	},
	[VoucherLimit.SignerCap]: {
		title: 'Hourly spending limit is below running costs',
		paused: 'the hourly spending limit was reached',
		fix: BillingFix.SignerLimit,
	},
	[VoucherLimit.SignerBudget]: {
		title: 'Total spending limit is used up',
		paused: 'the total spending limit was used up',
		fix: BillingFix.SignerLimit,
	},
	[VoucherLimit.CustomerBalance]: {
		title: 'Funds are exhausted',
		paused: 'the escrow balance ran out',
		fix: BillingFix.Funding,
	},
	[VoucherLimit.MonthlyBudget]: {
		title: 'Monthly spend limit reached',
		paused: 'the monthly spend limit was reached',
		fix: BillingFix.SpendLimits,
	},
	[VoucherLimit.HostKeyRetired]: {
		title: 'The host replaced its payment key',
		paused: 'the host replaced its payment key',
		fix: BillingFix.Support,
	},
} as const satisfies Record<
	VoucherLimit,
	{ title: string; paused: string; fix: BillingFix }
>;

export const PAYMENT_HOLD_PENDING_LABEL = 'payments are catching up';

export function automaticPaymentsDescription(
	gap: AutomaticPaymentsGap
): string {
	switch (gap.reason) {
		case VoucherLimit.SignerExpired:
			return gap.expiresAt
				? `They expired on ${formatDateTime(gap.expiresAt)}. Turn them on again before starting billable sandboxes.`
				: 'Turn them on again before starting billable sandboxes.';
		case VoucherLimit.SignerCap:
			return `Running sandboxes cost ${formatHourlyPrice(gap.hourlySpendMicroUsd)} but the limit is ${gap.hourlyCapMicroUsd === null ? 'lower' : formatHourlyPrice(gap.hourlyCapMicroUsd)}.`;
		case VoucherLimit.SignerBudget:
			return gap.spendCapMicroUsd === null
				? 'Raise the total limit so Snapflow can keep paying your hosts.'
				: `The total limit of ${formatUsd(gap.spendCapMicroUsd)} is nearly spent. Raise it so Snapflow can keep paying your hosts.`;
		default:
			return 'Billable sandboxes cannot start and running ones pause once payments fall behind.';
	}
}

function automaticPaymentsNotice(
	overview: BillingOverview | undefined
): BillingNotice | null {
	const gap = overview?.automaticPayments;
	if (!gap) return null;
	const copy = PAYMENT_HOLD_COPY[gap.reason];
	return notice(
		BillingNoticeId.AutomaticPayments,
		'error',
		AttentionSeverity.Action,
		copy.title,
		automaticPaymentsDescription(gap),
		copy.fix
	);
}

function autoTopUpNotice(
	autoTopUps: AutoTopUps | undefined
): BillingNotice | null {
	const autoTopUp = autoTopUps?.items.find(
		(item) => item.status === AutoTopUpStatus.Failing
	);
	if (!autoTopUp) return null;
	return notice(
		BillingNoticeId.AutoTopUpFailing,
		'error',
		AttentionSeverity.Action,
		autoTopUp.lastFailedAt
			? `Auto top-up failed on ${formatDateTime(autoTopUp.lastFailedAt)}`
			: 'Auto top-up is failing',
		autoTopUp.failure
			? autoTopUpFailureMessage(autoTopUp.failure)
			: "Check the paying wallet's USDC and allowance.",
		BillingFix.AutoTopUp
	);
}

function newContractNotice(
	autoTopUps: AutoTopUps | undefined
): BillingNotice | null {
	const moved = autoTopUps?.items.some(
		(item) => item.status === AutoTopUpStatus.Off && item.previousTerms
	);
	if (!moved) return null;
	return notice(
		BillingNoticeId.AutoTopUpOff,
		'warning',
		AttentionSeverity.Action,
		'Auto top-up is off on the new contract',
		'Set it up again with your last terms from the paying wallet.',
		BillingFix.AutoTopUpAgain
	);
}

function budgetNotice(
	overview: BillingOverview | undefined
): BillingNotice | null {
	if (!overview?.admissionBlockers.includes('monthly_budget_exhausted')) {
		return null;
	}
	return notice(
		BillingNoticeId.MonthlyBudget,
		'error',
		AttentionSeverity.Action,
		'Monthly spend limit reached',
		withMonthlyLimit(
			'Raise it before starting new billable sandboxes.',
			overview
		),
		BillingFix.SpendLimits
	);
}

function lowRunwayNotice(
	overview: BillingOverview | undefined,
	autoTopUps: AutoTopUps | undefined
): BillingNotice | null {
	const funding = overview?.funding;
	if (funding?.state !== 'warning') return null;
	const runway = runwaySecondsOf(funding.runwaySeconds);
	return notice(
		BillingNoticeId.LowRunway,
		'warning',
		AttentionSeverity.Action,
		runway === null
			? 'Funds are running low'
			: `About ${formatDuration(runway, DurationStyle.Long)} of funds left`,
		refillAdvice(autoTopUps),
		BillingFix.Funding
	);
}

function signerNotice(
	delegation: VoucherDelegation | undefined
): BillingNotice | null {
	const grant = delegation?.delegatedSigner;
	if (!(delegation && grant?.status === EscrowSignerStatus.Active)) {
		return null;
	}
	if (signerBudgetLow(grant)) {
		return notice(
			BillingNoticeId.SignerBudget,
			'warning',
			AttentionSeverity.Action,
			'The total spending limit is running out',
			`${signerSpentLabel(grant)}. Raise it before automatic payments stop.`,
			BillingFix.SignerLimit
		);
	}
	if (secondsUntilExpiry(delegation, grant) >= SIGNER_EXPIRY_WARNING_SECONDS) {
		return null;
	}
	return notice(
		BillingNoticeId.SignerExpiring,
		'warning',
		AttentionSeverity.Action,
		`Automatic payments stop on ${formatDate(grant.expiresAt)}`,
		'Turn them on again before then.',
		BillingFix.Signer
	);
}

export function billingNotices({
	overview,
	delegation,
	autoTopUps,
	account,
}: BillingAttentionSources): BillingNotice[] {
	return [
		frozenNotice(account),
		outOfFundsNotice(overview, autoTopUps),
		automaticPaymentsNotice(overview),
		autoTopUpNotice(autoTopUps),
		newContractNotice(autoTopUps),
		budgetNotice(overview),
		lowRunwayNotice(overview, autoTopUps),
		signerNotice(delegation),
	].filter((each) => each !== null);
}
