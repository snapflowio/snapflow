/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	FUNDING_DIALOG_PARAM,
	FundingDialog,
} from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import { PUBLIC_PRICING } from '@snapflow/schemas/billing/constants/public-pricing.constants';
import { STORAGE_FREE_GIB } from '@snapflow/schemas/billing/constants/storage-allowance.constants';
import {
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import {
	FUNDING_POLICY,
	FundingNoticeKind,
	RunwayWarning,
} from '../../billing/constants/funding.constants';
import type { FundingNotice } from '../../billing/events/funding-notice.event';
import { MICRO_USD_PER_CENT } from '../../common/constants/money.constants';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { HOURS_PER_BILLING_MONTH } from '../../marketplace/constants/pricing.constants';
import { VoucherLimit } from '../../settlement/enums/vouchers/voucher-limit.enum';
import { DASHBOARD_NOTICE_PATH } from '../constants/notice.constants';
import type { NoticeAction, NoticeCopy } from '../types/notice.types';
import { formatNoticeDate } from './notice-format.util';

const RUNWAY_HEADING = {
	[RunwayWarning.DAY]: 'Less than a day of balance left',
	[RunwayWarning.HOUR]: 'Less than an hour of balance left',
} as const satisfies Record<RunwayWarning, string>;

const DEPOSIT_NOTE =
	'Deposit USDC or turn on auto top-up to keep your sandboxes and services running.';

const SPENDING_NOTE = 'Allow spending to keep them running.';

function fundingAction(label: string, dialog: FundingDialog): NoticeAction {
	return {
		label,
		path: DASHBOARD_NOTICE_PATH.BILLING,
		search: { [FUNDING_DIALOG_PARAM]: dialog },
	};
}

const ADD_FUNDS = fundingAction('Add funds', FundingDialog.Deposit);

const CHECK_AUTO_TOP_UP = fundingAction(
	'Check auto top-up',
	FundingDialog.AutoTopUp
);

const ALLOW_SPENDING = fundingAction(
	'Allow spending',
	FundingDialog.AutomaticPayments
);

const EXTEND_SPENDING = fundingAction(
	'Extend spending permission',
	FundingDialog.AutomaticPayments
);

const RAISE_SIGNER_LIMIT = fundingAction(
	'Raise the limit',
	FundingDialog.AutomaticPayments
);

const RAISE_SPEND_LIMIT = fundingAction(
	'Raise the monthly spend limit',
	FundingDialog.SpendLimits
);

const OPEN_BILLING: NoticeAction = {
	label: 'Open billing',
	path: DASHBOARD_NOTICE_PATH.BILLING,
};

const PAYMENT_HOLD_CAUSE = {
	[VoucherLimit.SIGNER_MISSING]: 'spending permission is off',
	[VoucherLimit.SIGNER_REVOKED]: 'spending permission was removed',
	[VoucherLimit.SIGNER_THAWING]: 'spending permission is turning off',
	[VoucherLimit.SIGNER_EXPIRED]: 'spending permission expired',
	[VoucherLimit.SIGNER_CAP]: 'the hourly spending limit was reached',
	[VoucherLimit.SIGNER_BUDGET]: 'the total spending limit was reached',
	[VoucherLimit.CUSTOMER_BALANCE]: 'the escrow balance ran out',
	[VoucherLimit.MONTHLY_BUDGET]: 'the monthly spend limit was reached',
	[VoucherLimit.ACCOUNT_SUSPENDED]:
		'payments from the team wallet are suspended',
	[VoucherLimit.DEPOSITS_DENIED]:
		'the team wallet can no longer pay for workloads',
	[VoucherLimit.SANCTIONS_CASE]: 'a compliance review is open',
} as const satisfies Record<VoucherLimit, string>;

const PAYMENT_HOLD_CATCHING_UP = 'its payments fell behind';

const PAYMENT_HOLD_FIX = {
	[VoucherLimit.SIGNER_MISSING]: ALLOW_SPENDING,
	[VoucherLimit.SIGNER_REVOKED]: ALLOW_SPENDING,
	[VoucherLimit.SIGNER_THAWING]: ALLOW_SPENDING,
	[VoucherLimit.SIGNER_EXPIRED]: {
		...ALLOW_SPENDING,
		label: 'Allow spending again',
	},
	[VoucherLimit.SIGNER_CAP]: RAISE_SIGNER_LIMIT,
	[VoucherLimit.SIGNER_BUDGET]: RAISE_SIGNER_LIMIT,
	[VoucherLimit.CUSTOMER_BALANCE]: ADD_FUNDS,
	[VoucherLimit.MONTHLY_BUDGET]: RAISE_SPEND_LIMIT,
	[VoucherLimit.ACCOUNT_SUSPENDED]: OPEN_BILLING,
	[VoucherLimit.DEPOSITS_DENIED]: OPEN_BILLING,
	[VoucherLimit.SANCTIONS_CASE]: OPEN_BILLING,
} as const satisfies Record<VoucherLimit, NoticeAction>;

function plural(count: bigint, unit: string): string {
	return `${count} ${unit}${count === 1n ? '' : 's'}`;
}

function duration(seconds: bigint): string {
	const hours = seconds / BigInt(SECONDS_PER_HOUR);
	if (hours > 0n) return plural(hours, 'hour');
	return plural(seconds / BigInt(SECONDS_PER_MINUTE), 'minute');
}

function diskRelease(disksReleaseAt: string): string {
	return `Disks and volumes are paid for and kept until ${formatNoticeDate(disksReleaseAt)}, then released. Volumes with a backup can be restored from it later.`;
}

function storedDataDeletion(storedDataDeleteAt: string): string {
	return `Archives, snapshots, backups and earlier versions in Snapflow storage are kept until ${formatNoticeDate(storedDataDeleteAt)}. Then the oldest are deleted until ${STORAGE_FREE_GIB} GiB is left.`;
}

function storageDebt(
	storageMicroUsdPerHour: string,
	owedMicroUsd?: string
): string {
	const monthly = MicroUsd.parse(storageMicroUsdPerHour)
		.multiply(HOURS_PER_BILLING_MONTH)
		.divideCeil(MICRO_USD_PER_CENT)
		.multiply(MICRO_USD_PER_CENT);
	const owed = owedMicroUsd
		? ` So far $${MicroUsd.parse(owedMicroUsd).toUsd()} is owed.`
		: '';
	return `Storage above ${STORAGE_FREE_GIB} GiB keeps costing $${monthly.toUsd()} a month and is due when you return.${owed}`;
}

function spendLimitProgress(
	organizationName: string,
	notice: { monthSpendMicroUsd: string; monthlyLimitMicroUsd: string }
): string {
	const spent = MicroUsd.parse(notice.monthSpendMicroUsd).toUsd();
	const limit = MicroUsd.parse(notice.monthlyLimitMicroUsd).toUsd();
	return `${organizationName} has spent $${spent} of its $${limit} limit this month.`;
}

function refundPaidCopy(
	organizationName: string,
	notice: Extract<FundingNotice, { kind: typeof FundingNoticeKind.REFUND_PAID }>
): NoticeCopy {
	const amount = MicroUsd.parse(notice.amountMicroUsd).toUsd();
	return {
		subject: `${organizationName}: refund paid`,
		heading: 'Refund paid',
		paragraphs: [
			notice.recipientAddress === null
				? `Snapflow credited $${amount} to the balance of ${organizationName}. New usage draws on the credit first.`
				: `Snapflow refunded $${amount} to ${notice.recipientAddress}.`,
			...(notice.transactionHash
				? [`Transaction: ${notice.transactionHash}`]
				: []),
		],
		note: 'The billing history shows the refund.',
		action: OPEN_BILLING,
	};
}

export function fundingNoticeCopy(
	organizationName: string,
	notice: FundingNotice
): NoticeCopy {
	switch (notice.kind) {
		case FundingNoticeKind.RUNWAY_WARNING:
			return {
				subject: `${organizationName}: ${RUNWAY_HEADING[notice.warning].toLowerCase()}`,
				heading: RUNWAY_HEADING[notice.warning],
				paragraphs: [
					`At $${MicroUsd.parse(notice.burnMicroUsdPerHour).toUsd()} an hour, the balance of ${organizationName} lasts about ${duration(BigInt(notice.runwaySeconds))}. ${FUNDING_POLICY.diskRetentionDays} days of your disks are set aside from it.`,
					'After that, sandboxes and services stop. Stopped sandboxes are archived, or deleted if they are set to delete when stopped. New backups pause.',
				],
				note: DEPOSIT_NOTE,
				action: ADD_FUNDS,
			};
		case FundingNoticeKind.COMPUTE_STOPPED:
			return {
				subject: `${organizationName}: everything stopped, balance too low`,
				heading: 'Your sandboxes and services were stopped',
				paragraphs: [
					`The balance of ${organizationName} is too low, so its sandboxes and services were stopped. Sandboxes set to delete when stopped were deleted; the others were archived. New backups are paused.`,
					...(notice.disksReleaseAt
						? [diskRelease(notice.disksReleaseAt)]
						: []),
					...(notice.storedDataDeleteAt
						? [storedDataDeletion(notice.storedDataDeleteAt)]
						: []),
					...(notice.storageMicroUsdPerHour
						? [storageDebt(notice.storageMicroUsdPerHour)]
						: []),
				],
				note: 'Deposit USDC to start them again.',
				action: ADD_FUNDS,
			};
		case FundingNoticeKind.DISK_RELEASE_SCHEDULED:
			return {
				subject: `${organizationName}: disks are released soon`,
				heading: 'Your disks are released soon',
				paragraphs: [
					`The balance of ${organizationName} is still too low.`,
					diskRelease(notice.disksReleaseAt),
				],
				note: 'Deposit before then to keep them.',
				action: ADD_FUNDS,
			};
		case FundingNoticeKind.STORED_DATA_DELETION_SCHEDULED:
			return {
				subject: `${organizationName}: stored data is deleted soon`,
				heading: `Stored data above ${STORAGE_FREE_GIB} GiB is deleted soon`,
				paragraphs: [
					`The balance of ${organizationName} is still too low.`,
					storedDataDeletion(notice.storedDataDeleteAt),
					storageDebt(
						notice.storageMicroUsdPerHour,
						notice.storageOwedMicroUsd
					),
				],
				note: 'Deposit before then to keep it.',
				action: ADD_FUNDS,
			};
		case FundingNoticeKind.AUTO_TOP_UP_FAILED:
			return {
				subject: `${organizationName}: auto top-up failed`,
				heading: 'An auto top-up failed',
				paragraphs: [
					`Snapflow could not add $${MicroUsd.parse(notice.amountMicroUsd).toUsd()} to the balance of ${organizationName}: ${notice.reason}.`,
				],
				note: DEPOSIT_NOTE,
				action: CHECK_AUTO_TOP_UP,
			};
		case FundingNoticeKind.SIGNER_EXPIRING:
			return {
				subject: `${organizationName}: spending permission ends soon`,
				heading: 'Spending permission ends soon',
				paragraphs: [
					`Spending permission for ${organizationName} ends on ${formatNoticeDate(notice.expiresAt)}.`,
					'Without it, Snapflow cannot charge your balance, so your sandboxes and services pause.',
				],
				note: 'Extend it before then to keep them running.',
				action: EXTEND_SPENDING,
			};
		case FundingNoticeKind.SIGNER_EXPIRED:
			return {
				subject: `${organizationName}: spending permission expired`,
				heading: 'Spending permission expired',
				paragraphs: [
					`Spending permission for ${organizationName} expired on ${formatNoticeDate(notice.expiresAt)}.`,
					'Without it, Snapflow cannot charge your balance, so your sandboxes and services pause.',
				],
				note: SPENDING_NOTE,
				action: ALLOW_SPENDING,
			};
		case FundingNoticeKind.SIGNER_REVOKED:
			return {
				subject: `${organizationName}: spending permission removed`,
				heading: 'Spending permission was removed',
				paragraphs: [
					`Spending permission for ${organizationName} was removed.`,
					'Without it, Snapflow cannot charge your balance, so your sandboxes and services pause.',
				],
				note: SPENDING_NOTE,
				action: ALLOW_SPENDING,
			};
		case FundingNoticeKind.SPEND_LIMIT_WARNING:
			return {
				subject: `${organizationName}: close to the monthly spend limit`,
				heading: 'Close to the monthly spend limit',
				paragraphs: [
					spendLimitProgress(organizationName, notice),
					notice.pausesRentals
						? 'At the limit, sandboxes and services pause and new ones cannot start.'
						: 'Nothing stops at the limit: it is set to warn only.',
				],
				note: 'The month resets on the 1st, UTC.',
				action: RAISE_SPEND_LIMIT,
			};
		case FundingNoticeKind.SPEND_LIMIT_REACHED:
			return {
				subject: `${organizationName}: monthly spend limit reached`,
				heading: 'Monthly spend limit reached',
				paragraphs: [
					spendLimitProgress(organizationName, notice),
					notice.pausesRentals
						? 'Sandboxes and services pause and new ones cannot start until you raise the limit or the month resets.'
						: 'Everything keeps running: the limit is set to warn only.',
				],
				note: 'The month resets on the 1st, UTC.',
				action: RAISE_SPEND_LIMIT,
			};
		case FundingNoticeKind.SANDBOX_PAUSED_FOR_PAYMENT:
			return {
				subject: `${organizationName}: ${notice.sandboxName} paused for payment`,
				heading: `${notice.sandboxName} was paused`,
				paragraphs: [
					`Snapflow paused ${notice.sandboxName} because ${notice.reason ? PAYMENT_HOLD_CAUSE[notice.reason] : PAYMENT_HOLD_CATCHING_UP}.`,
				],
				note: 'It resumes on its own once payments cover it again.',
				action: notice.reason
					? PAYMENT_HOLD_FIX[notice.reason]
					: ALLOW_SPENDING,
			};
		case FundingNoticeKind.ACCOUNT_SUSPENDED:
			return {
				subject: `${organizationName}: account suspended`,
				heading: 'Account suspended',
				paragraphs: [
					`Snapflow suspended payments from the team wallet of ${organizationName}: ${notice.reason}.`,
					`Sandboxes and services stop, and the escrow keeps the balance until the review ends. A suspension lasts at most ${PUBLIC_PRICING.FRAUD_SUSPENSION_DAYS} days and is never extended.`,
				],
				note: 'Reply to this email to ask for a review.',
				action: OPEN_BILLING,
			};
		case FundingNoticeKind.SERVICE_REFUSED:
			return {
				subject: `${organizationName}: account cannot be used`,
				heading: 'This account cannot be used',
				paragraphs: [
					`This account cannot be used. ${notice.reason}. You can contact us to correct an error.`,
					'Running sandboxes and services stop, data is kept, and no new payments are taken.',
				],
				note: 'Reply to this email if you think this is a mistake.',
				action: OPEN_BILLING,
			};
		case FundingNoticeKind.REFUND_PAID:
			return refundPaidCopy(organizationName, notice);
		case FundingNoticeKind.SANCTIONS_REVIEW_PENDING:
			return {
				subject: `${organizationName}: we need to check your details`,
				heading: 'We need to check your details',
				paragraphs: [
					`Snapflow needs to check the details of ${organizationName} before it takes new payments or starts new workloads. Running workloads keep running.`,
					`You can upload evidence such as a date of birth, nationality or registration number from the dashboard. The review ends by ${formatNoticeDate(notice.reviewDueAt)}.`,
				],
				note: 'Most reviews end with nothing to change. Snapflow emails you when it ends.',
				action: OPEN_BILLING,
			};
		case FundingNoticeKind.SANCTIONS_CASE_CLEARED:
			return {
				subject: `${organizationName}: compliance review cleared`,
				heading: 'Compliance review cleared',
				paragraphs: [
					`The compliance review of ${organizationName} is closed with nothing to change.`,
				],
				note: 'Payments and withdrawals work again. Services that were stopped for the review are being started again. Sandboxes and previews stay stopped: start them when you need them.',
				action: OPEN_BILLING,
			};
		case FundingNoticeKind.VAT_NUMBER_REJECTED:
			return {
				subject: `${organizationName}: VAT number not confirmed`,
				heading: 'The VAT number could not be confirmed',
				paragraphs: [
					`The official VAT register does not list the VAT number on the billing details of ${organizationName} for ${notice.country}.`,
					'VAT is added to every charge from now on.',
				],
				note: 'Save the billing details with a registered VAT number to be reverse charged again.',
				action: OPEN_BILLING,
			};
	}
}
