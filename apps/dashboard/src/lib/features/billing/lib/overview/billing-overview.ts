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
import { FundingDialog } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import {
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
} from '@snapflow/schemas/common/constants/time.constants';
import { SUPPORT_HREF } from '#lib/config/support.ts';
import { AttentionSeverity } from '#lib/features/home/lib/attention-item.ts';
import {
	DurationStyle,
	formatDate,
	formatDateTime,
	formatDuration,
} from '#lib/utils/format.ts';
import { formatHourlyPrice, formatUsd, hasMicroUsd } from '#lib/utils/usd.ts';
import {
	autoTopUpFailureMessage,
	autoTopUpMoved,
	autoTopUpShortfall,
	primaryAutoTopUp,
} from '../funding/auto-top-up-state.ts';
import { fundingDialogHref } from '../funding/funding-dialog-link.ts';
import { computeStoppedDescription } from '../funding/funding-return.ts';
import { signerBudgetLow, signerSpentLabel } from '../signer/signer-budget.ts';
import { signerExpiresSoon } from '../signer/signer-step.ts';

const START_RUNWAY_SECONDS = SECONDS_PER_HOUR;

export const BillingFix = {
	Funding: 'funding',
	SignerLimit: 'signer-limit',
	ExtendSigner: 'extend-signer',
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
	[BillingFix.ExtendSigner]: 'Extend permission',
	[BillingFix.Signer]: 'Allow spending',
	[BillingFix.AutoTopUp]: 'Check auto top-up',
	[BillingFix.AutoTopUpAgain]: 'Set up again',
	[BillingFix.SpendLimits]: 'Spend limits',
	[BillingFix.Support]: 'Contact support',
} as const satisfies Record<BillingFix, string>;

export const BillingNoticeId = {
	Suspended: 'billing-suspended',
	DepositsDenied: 'billing-deposits-denied',
	ComputeStopped: 'billing-compute-stopped',
	StartRunway: 'billing-start-runway',
	StartsRestricted: 'billing-starts-restricted',
	AutomaticPayments: 'billing-automatic-payments',
	AutoTopUpFailing: 'billing-auto-top-up-failing',
	AutoTopUpTerms: 'billing-auto-top-up-terms',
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
	[BillingFix.SignerLimit]: FundingDialog.AutomaticPayments,
	[BillingFix.ExtendSigner]: FundingDialog.AutomaticPayments,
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

const LONG_RUNWAY_DAYS = 365;
const LONG_RUNWAY_SECONDS = LONG_RUNWAY_DAYS * SECONDS_PER_DAY;
const WHOLE_DAYS_RUNWAY_DAYS = 7;
const WHOLE_DAYS_RUNWAY_SECONDS = WHOLE_DAYS_RUNWAY_DAYS * SECONDS_PER_DAY;
const LONG_RUNWAY_LABEL = 'More than a year';

export function formatRunway(runwaySeconds: string | null | undefined) {
	const seconds = runwaySecondsOf(runwaySeconds);
	if (seconds === null) return null;
	if (seconds > LONG_RUNWAY_SECONDS) return LONG_RUNWAY_LABEL;
	const rounded =
		seconds > WHOLE_DAYS_RUNWAY_SECONDS
			? seconds - (seconds % SECONDS_PER_DAY)
			: seconds;
	return `≈ ${formatDuration(rounded, DurationStyle.Long)}`;
}

function lastHour({ runwaySeconds }: BillingOverview['funding']): boolean {
	const runway = runwaySecondsOf(runwaySeconds);
	return runway !== null && runway < START_RUNWAY_SECONDS;
}

const SUSPENSION_DESCRIPTION =
	'Snapflow stopped charging and deposits while it checks payments from the team wallet. The suspension ends on its own on this date and your balance stays yours.';

const DEPOSITS_DENIED_DESCRIPTION =
	'Snapflow blocked this account for an account check, so it cannot add funds or pay for workloads. The block is lifted after the check is cleared. Contact us if yours is already cleared.';

function suspensionNotice(
	account: EscrowAccount | undefined
): BillingNotice | null {
	if (!account?.suspension) return null;
	return notice(
		BillingNoticeId.Suspended,
		'error',
		AttentionSeverity.Blocking,
		`Payments suspended until ${formatDate(account.suspension.endsAt)}`,
		SUSPENSION_DESCRIPTION,
		BillingFix.Support
	);
}

function depositsDeniedNotice(
	account: EscrowAccount | undefined
): BillingNotice | null {
	if (!account?.depositsDenied) return null;
	return notice(
		BillingNoticeId.DepositsDenied,
		'error',
		AttentionSeverity.Blocking,
		'Deposits are refused',
		DEPOSITS_DENIED_DESCRIPTION,
		BillingFix.Support
	);
}

function outOfFundsNotice(
	overview: BillingOverview | undefined,
	autoTopUps: AutoTopUps | undefined,
	account: EscrowAccount | undefined
): BillingNotice | null {
	if (!overview) return null;
	const { funding } = overview;
	if (funding.computeStoppedAt) {
		return notice(
			BillingNoticeId.ComputeStopped,
			'error',
			AttentionSeverity.Blocking,
			`Compute stopped on ${formatDate(funding.computeStoppedAt)}`,
			computeStoppedDescription(overview, account),
			BillingFix.Funding
		);
	}
	if (
		!hasMicroUsd(funding.currentBurnMicroUsdPerHour) &&
		!overview.admissionBlockers.includes('monthly_budget_exhausted')
	) {
		return null;
	}
	if (lastHour(funding)) {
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
			'New rentals are blocked',
			withMonthlyLimit(
				'Funds or a spend limit ran out, or spending permission is off.',
				overview
			),
			BillingFix.SpendLimits
		);
	}
	return null;
}

export const PAYMENT_HOLD_COPY = {
	[VoucherLimit.SignerMissing]: {
		title: 'Spending permission is off',
		paused: 'spending permission is off',
		fix: BillingFix.Signer,
	},
	[VoucherLimit.SignerRevoked]: {
		title: 'Spending permission was removed',
		paused: 'spending permission was removed',
		fix: BillingFix.Signer,
	},
	[VoucherLimit.SignerThawing]: {
		title: 'Spending permission is turning off',
		paused: 'spending permission is turning off',
		fix: BillingFix.Signer,
	},
	[VoucherLimit.SignerExpired]: {
		title: 'Spending permission expired',
		paused: 'spending permission expired',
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
	[VoucherLimit.AccountSuspended]: {
		title: 'Payments are suspended',
		paused: 'payments from the team wallet are suspended',
		fix: BillingFix.Support,
	},
	[VoucherLimit.DepositsDenied]: {
		title: 'Deposits are refused',
		paused: 'Snapflow blocked deposits for an account check',
		fix: BillingFix.Support,
	},
	[VoucherLimit.SanctionsCase]: {
		title: 'We need to check your details',
		paused: 'Snapflow is checking your details',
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
				? `It expired on ${formatDateTime(gap.expiresAt)}. Allow spending again to start sandboxes and services.`
				: 'Allow spending again to start sandboxes and services.';
		case VoucherLimit.SignerCap:
			return `Running sandboxes and services cost ${formatHourlyPrice(gap.hourlySpendMicroUsd)} but the limit is ${gap.hourlyCapMicroUsd === null ? 'lower' : formatHourlyPrice(gap.hourlyCapMicroUsd)}.`;
		case VoucherLimit.SignerBudget:
			return gap.spendCapMicroUsd === null
				? 'Raise the total limit to keep your work running.'
				: `The total limit of ${formatUsd(gap.spendCapMicroUsd)} is nearly spent. Raise it to keep your work running.`;
		default:
			return 'Sandboxes and services cannot start, and running ones soon pause.';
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

function autoTopUpTermsNotice(
	autoTopUps: AutoTopUps | undefined
): BillingNotice | null {
	const shortfall = autoTopUps && autoTopUpShortfall(autoTopUps);
	if (!shortfall) return null;
	return notice(
		BillingNoticeId.AutoTopUpTerms,
		'warning',
		AttentionSeverity.Action,
		'Auto top-up may not keep rentals running',
		shortfall,
		BillingFix.AutoTopUp
	);
}

function newContractNotice(
	autoTopUps: AutoTopUps | undefined
): BillingNotice | null {
	if (!autoTopUps?.items.some(autoTopUpMoved)) return null;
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
			'Raise it before starting new billable sandboxes or services.',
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
	if (funding?.state !== 'warning' || lastHour(funding)) return null;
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
			`${signerSpentLabel(grant)}. Raise it to keep your work running.`,
			BillingFix.SignerLimit
		);
	}
	if (!signerExpiresSoon(grant, delegation.chainNowSeconds)) {
		return null;
	}
	return notice(
		BillingNoticeId.SignerExpiring,
		'warning',
		AttentionSeverity.Action,
		`Spending permission ends on ${formatDate(grant.expiresAt)}`,
		'Extend it before then to keep your work running.',
		BillingFix.ExtendSigner
	);
}

export function billingNotices({
	overview,
	delegation,
	autoTopUps,
	account,
}: BillingAttentionSources): BillingNotice[] {
	return [
		suspensionNotice(account),
		depositsDeniedNotice(account),
		outOfFundsNotice(overview, autoTopUps, account),
		automaticPaymentsNotice(overview),
		autoTopUpNotice(autoTopUps),
		autoTopUpTermsNotice(autoTopUps),
		newContractNotice(autoTopUps),
		budgetNotice(overview),
		lowRunwayNotice(overview, autoTopUps),
		signerNotice(delegation),
	].filter((each) => each !== null);
}
