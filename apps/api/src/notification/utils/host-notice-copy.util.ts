/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LEGAL_POLICY } from '@snapflow/legal';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { MachineCheck } from '../../machine/constants/machine-check.constants';
import {
	MACHINE_QUALIFICATION_CHECK,
	MACHINE_QUALIFICATION_REASON,
} from '../../machine/constants/machine-qualification.constants';
import { EarningsReductionReason } from '../../settlement/enums/earnings/earnings-reduction-reason.enum';
import { TIER_REASON } from '../../verification/constants/machine-tier.constants';
import { benchmarkFailureGuidance } from '../../verification/utils/benchmark/benchmark-guidance.util';
import {
	DASHBOARD_NOTICE_PATH,
	HostNoticeKind,
} from '../constants/notice.constants';
import type { HostNotice } from '../events/host-notice.event';
import type { NoticeAction, NoticeCopy } from '../types/notice.types';
import { formatNoticeDate } from './notice-format.util';
import { taxNoticeCopy } from './tax-notice-copy.util';

const MACHINE_CHECK_FAILURE_LABEL: Readonly<Record<string, string>> = {
	[MACHINE_QUALIFICATION_CHECK.RUNTIME_HEALTH]: 'Runtime health',
	[MACHINE_QUALIFICATION_CHECK.STORAGE_IO]: 'Storage I/O',
	[MACHINE_QUALIFICATION_CHECK.CPU_BOUNDED_WORK]: 'CPU work',
	[MACHINE_QUALIFICATION_CHECK.MACHINE_IDENTITY]: 'Machine identity',
	[MACHINE_QUALIFICATION_CHECK.CANARY_MICROVM]: 'Canary microVM',
	[MACHINE_QUALIFICATION_CHECK.ISOLATION_PROBE]: 'Workload isolation',
	[MACHINE_QUALIFICATION_REASON.MALFORMED_EVIDENCE]: 'Readable check results',
	[MACHINE_QUALIFICATION_REASON.REPLAYED]: 'Fresh check results',
	[MACHINE_QUALIFICATION_REASON.WRONG_KEY]: 'Machine key',
	[MACHINE_QUALIFICATION_REASON.WRONG_AUDIENCE]: 'Qualification audience',
	[MACHINE_QUALIFICATION_REASON.WRONG_ENVIRONMENT]: 'Unchanged environment',
	[MACHINE_QUALIFICATION_REASON.SIGNATURE_INVALID]: 'Signed check results',
	[MACHINE_QUALIFICATION_REASON.CHECK_FAILED]: 'Functional checks',
	[TIER_REASON.BENCHMARK_MISSING]: 'Passing benchmark',
	[TIER_REASON.BENCHMARK_EXPIRED]: 'Current benchmark',
	[TIER_REASON.INVENTORY_CHANGED]: 'Unchanged hardware since the benchmark',
	[TIER_REASON.FINGERPRINT_CONFLICT]: 'Unique machine fingerprint',
	[TIER_REASON.HARDWARE_UNIDENTIFIED]: 'Readable hardware identity',
	[TIER_REASON.NETWORK_BELOW_MINIMUM]: 'Minimum network speed',
	[TIER_REASON.DISK_BELOW_MINIMUM]: 'Minimum disk speed',
	[TIER_REASON.NETWORK_BELOW_VERIFIED]: 'Network speed for Verified',
	[TIER_REASON.RESTRICTED]: 'No restriction',
	[TIER_REASON.UPTIME]: 'Minimum uptime',
	[TIER_REASON.SPOT_CHECKS_MISSING]: 'Enough passed spot checks',
	[TIER_REASON.SPOT_CHECK_FAILED]: 'No failed spot checks',
};

const MACHINE_CHECK_COPY = {
	[MachineCheck.QUALIFICATION]: {
		failed: 'failed qualification',
		consequence:
			'Snapflow runs the checks again later. Until it passes, it may get no new sandboxes.',
	},
	[MachineCheck.TIER]: {
		failed: 'lost its tier',
		consequence: 'It is listed at a lower tier until the requirements are met.',
	},
	[MachineCheck.BENCHMARK]: {
		failed: 'failed its benchmark',
		consequence:
			'Snapflow does not retry it automatically. Fix the problem, then run the benchmark again from the listing page.',
	},
	[MachineCheck.ISOLATION]: {
		failed: 'failed its isolation probe',
		consequence:
			'Until it passes, it gets no new work. Snapflow runs the probe again later.',
	},
} as const satisfies Record<
	MachineCheck,
	{ failed: string; consequence: string }
>;

function failureLabel(check: MachineCheck, failure: string): string {
	if (check === MachineCheck.BENCHMARK) {
		return benchmarkFailureGuidance(failure).summary;
	}
	if (check === MachineCheck.ISOLATION) {
		return `Workload isolation (${failure})`;
	}
	return MACHINE_CHECK_FAILURE_LABEL[failure] ?? failure;
}

const BASIS_POINTS_PER_PERCENT = 100;

const EARNINGS_REDUCTION_REASON_COPY = {
	[EarningsReductionReason.FAILED_SUPPLY]:
		'a customer was refunded for capacity a machine did not supply',
	[EarningsReductionReason.FRAUD]:
		'usage was falsified or caused by fraud or a breach of the Host Terms',
	[EarningsReductionReason.PAYMENT_REVERSED]:
		"a customer's payment for the usage was reversed",
	[EarningsReductionReason.METERING_ERROR]:
		'a customer was refunded for a metering error on a machine',
	[EarningsReductionReason.SANCTIONS_BLOCK]:
		'sanctions law requires Snapflow to block these earnings',
} as const satisfies Record<EarningsReductionReason, string>;

function usd(amount: MicroUsd): string {
	return `$${amount.toUsd()}`;
}

const VIEW_PAYOUTS: NoticeAction = {
	label: 'View payouts',
	path: DASHBOARD_NOTICE_PATH.EARNINGS,
};

const machinePath = (machineId: string, page: string) =>
	`${DASHBOARD_NOTICE_PATH.MACHINES}/${encodeURIComponent(machineId)}${page}`;

export function checkMachine(machineId: string): NoticeAction {
	return {
		label: 'Check machine',
		path: machinePath(machineId, DASHBOARD_NOTICE_PATH.MACHINE_HEALTH),
	};
}

function viewListing(machineId: string): NoticeAction {
	return {
		label: 'Review the price',
		path: machinePath(machineId, DASHBOARD_NOTICE_PATH.MACHINE_LISTING),
	};
}

export function hostNoticeCopy(
	organizationName: string,
	notice: HostNotice
): NoticeCopy {
	switch (notice.kind) {
		case HostNoticeKind.PAYOUT_SENT:
			return {
				subject: `${organizationName}: payout sent`,
				heading: 'Payout sent',
				paragraphs: [
					`The payouts contract sent ${usd(MicroUsd.parse(notice.amountMicroUsd))} of the earnings of ${organizationName} to ${notice.payoutAddress}.`,
					`Transaction: ${notice.transactionHash}`,
				],
				note: 'The earnings page lists every payout.',
				action: VIEW_PAYOUTS,
			};
		case HostNoticeKind.PAYOUT_WALLET_MISSING:
			return {
				subject: `${organizationName}: payouts need a payout wallet`,
				heading: 'Payouts need a payout wallet',
				paragraphs: [
					`${organizationName} earns on its machines, but has no payout wallet that can receive the earnings.`,
				],
				note: 'Link a payout wallet so earnings can be posted to it.',
				action: { ...VIEW_PAYOUTS, label: 'Link payout wallet' },
			};
		case HostNoticeKind.PAYOUT_WALLET_CHANGED:
			return {
				subject: `${organizationName}: payout wallet changed`,
				heading: 'Payout wallet changed',
				paragraphs: [
					`Your payout wallet changed to ${notice.payoutAddress}. If this wasn't you, unlink it now.`,
				],
				note: `Accept the new wallet on each machine with "snapflow payout accept". Until a machine's change takes effect, Snapflow pauses the automatic payouts of that machine's earnings. They stay in the payouts contract, which pays only the wallet registered there.`,
				action: { ...VIEW_PAYOUTS, label: 'Review payout wallet' },
			};
		case HostNoticeKind.PAYOUT_CHANGE_SCHEDULED:
			return {
				subject: `${notice.machineName}: payout address change scheduled`,
				heading: 'Payout address change scheduled',
				paragraphs: [
					`The host key of ${notice.machineName} asked the payouts contract to send its earnings to ${notice.payoutAddress} from ${formatNoticeDate(notice.effectiveAt)}.`,
					notice.approved
						? `That is the payout wallet of ${organizationName}.`
						: `That is not the payout wallet of ${organizationName}. If this wasn't you, cancel the change with your current payout wallet before it takes effect.`,
				],
				note: 'Until then, withdrawals keep going to the current payout address.',
				action: { ...VIEW_PAYOUTS, label: 'Review payout address' },
			};
		case HostNoticeKind.PAYOUT_CHANGE_CANCELLED:
			return {
				subject: `${notice.machineName}: payout address change cancelled`,
				heading: 'Payout address change cancelled',
				paragraphs: [
					`The scheduled change of ${notice.machineName}'s payout address to ${notice.payoutAddress} was cancelled.`,
				],
				note: 'Withdrawals keep going to the current payout address.',
				action: VIEW_PAYOUTS,
			};
		case HostNoticeKind.PAYOUTS_HELD_TAX_FORM:
		case HostNoticeKind.TAX_RECIPIENT_COPY_AVAILABLE:
			return taxNoticeCopy(organizationName, notice);
		case HostNoticeKind.EARNINGS_REDUCED: {
			const locked = MicroUsd.parse(notice.lockedMicroUsd);
			const offset = MicroUsd.parse(notice.offsetMicroUsd);
			return {
				subject: `${organizationName}: earnings reduced`,
				heading: 'Earnings reduced',
				paragraphs: [
					`Snapflow reduced the earnings of ${organizationName} by ${usd(locked.add(offset))}: ${EARNINGS_REDUCTION_REASON_COPY[notice.reason]}.`,
					...(locked.isPositive()
						? [`${usd(locked)} is taken from earnings that are still locked.`]
						: []),
					...(offset.isPositive()
						? [
								`${usd(offset)} is subtracted from your next postings, because your locked earnings do not cover it.`,
							]
						: []),
				],
				note: `The earnings page lists every reduction. If you think this one is wrong, reply to this email within ${LEGAL_POLICY.HOST_PAYOUT_DISPUTE_DAYS} days.`,
				action: VIEW_PAYOUTS,
			};
		}
		case HostNoticeKind.HOST_EARNINGS_BLOCKED:
			return {
				subject: `${organizationName}: earnings blocked`,
				heading: 'Earnings are blocked',
				paragraphs: [
					`Earnings of ${organizationName} cannot be posted or withdrawn: ${notice.reason}.`,
				],
				note: 'Reply to this email if you think this is a mistake.',
				action: VIEW_PAYOUTS,
			};
		case HostNoticeKind.MACHINE_OFFLINE:
			return {
				subject: `${notice.machineName} is offline`,
				heading: `${notice.machineName} is offline`,
				paragraphs: [
					`Snapflow has not heard from ${notice.machineName} for a while, so no new sandboxes are placed on it.`,
				],
				note: 'Check that the machine is on and Snapflow is running.',
				action: checkMachine(notice.machineId),
			};
		case HostNoticeKind.MACHINE_FAILED:
			return {
				subject: `${notice.machineName} failed its checks`,
				heading: `${notice.machineName} failed its checks`,
				paragraphs: [
					notice.reason
						? `${notice.machineName} reported that it is not ready: ${notice.reason}`
						: `${notice.machineName} reported that it is not ready.`,
				],
				note: 'No sandboxes are placed on it until it passes.',
				action: checkMachine(notice.machineId),
			};
		case HostNoticeKind.MACHINE_IDLE:
			return {
				subject: `${notice.machineName} was rarely rented this week`,
				heading: `${notice.machineName} was rarely rented this week`,
				paragraphs: [
					`${notice.machineName} was rented ${(notice.utilizationBasisPoints / BASIS_POINTS_PER_PERCENT).toFixed(1)}% of the time over the last 7 days.`,
					notice.marketMedianRateMicroUsd
						? `It asks $${MicroUsd.parse(notice.currentRateMicroUsd).toUsd()} per ${notice.rateUnit}; comparable public machines ask a median of $${MicroUsd.parse(notice.marketMedianRateMicroUsd).toUsd()}.`
						: `It asks $${MicroUsd.parse(notice.currentRateMicroUsd).toUsd()} per ${notice.rateUnit}; no comparable public machine has a price yet.`,
				],
				note: 'Your rates are yours to set. The Pricing page shows what comparable machines ask and what each sandbox size earns.',
				action: viewListing(notice.machineId),
			};
		case HostNoticeKind.MACHINE_REGION_BLOCKED:
			return {
				subject: `${notice.machineName} was withdrawn`,
				heading: `${notice.machineName} was withdrawn`,
				paragraphs: [
					`${notice.machineName} now connects from a country or region where Snapflow cannot provide service, so Snapflow withdrew it.`,
					'It is no longer listed and takes no new sandboxes. Its sandboxes move to other machines, and its volumes get a final backup.',
				],
				note: 'Reply to this email if you think the location is wrong.',
				action: checkMachine(notice.machineId),
			};
		case HostNoticeKind.MACHINE_CHECK_FAILED: {
			const copy = MACHINE_CHECK_COPY[notice.check];
			return {
				subject: `${notice.machineName} ${copy.failed}`,
				heading: `${notice.machineName} ${copy.failed}`,
				paragraphs: [
					`${notice.machineName} did not meet these requirements: ${notice.failures.map((failure) => failureLabel(notice.check, failure)).join(', ')}.`,
					copy.consequence,
				],
				note: 'The health page shows what to fix.',
				action: checkMachine(notice.machineId),
			};
		}
	}
}
