/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { dateTimeCodec } from '@snapflow/schemas/common/fields/date-time.field';
import { pageLimit } from '@snapflow/schemas/common/fields/query.field';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { HOST_EARNINGS_PAGE_QUERY } from '../../constants/host-payouts.constants';
import { chargeKindSchema } from '../../enums/channels/charge-kind.enum';
import { postingHeldReasonSchema } from '../../enums/channels/posting-held-reason.enum';
import { earningsPostingStatusSchema } from '../../enums/earnings/earnings-posting-status.enum';
import { earningsReductionReasonSchema } from '../../enums/earnings/earnings-reduction-reason.enum';
import { hostTaxStatusSchema } from '../../enums/payouts/host-tax-status.enum';
import { hostWithdrawalSourceSchema } from '../../enums/payouts/host-withdrawal-source.enum';
import { payoutReadinessSchema } from '../../enums/payouts/payout-readiness.enum';
import { evmAddress } from '../fields/evm.field';
import { hostWithdrawalStatusSchema } from './host-withdrawal-status.dto';

const hostHeldReasonSchema = contract(
	'HostEarningsHeldReason',
	z.object({
		reason: postingHeldReasonSchema,
		charges: z.int().meta({ description: 'Charges whose posting it holds' }),
		amountMicroUsd: decimalString.meta({
			description: 'Unposted earnings it holds, micro-USD',
		}),
	})
);

export const hostEarningsSummarySchema = contract(
	'HostEarningsSummary',
	z.object({
		accruedUnpostedMicroUsd: decimalString.meta({
			description:
				"Earnings of the organization's machines that customers paid or signed a voucher for and that are not posted to the payouts contract yet, micro-USD; includes the held earnings that heldReasons lists",
		}),
		unsignedMicroUsd: decimalString.meta({
			description:
				"Earnings of the organization's machines for usage customers have not signed a voucher for yet, micro-USD; written off when the customer never pays",
		}),
		heldReasons: z.array(hostHeldReasonSchema).meta({
			description: 'Why some unposted earnings are held from posting',
		}),
		lockedMicroUsd: decimalString.meta({
			description: 'Posted earnings still inside the release delay, micro-USD',
		}),
		availableMicroUsd: decimalString.meta({
			description: 'Posted earnings that can be withdrawn now, micro-USD',
		}),
		nextUnlockAt: nullableTimestamp.meta({
			description: 'When the next locked earnings become available',
		}),
		postedThisYearMicroUsd: decimalString.meta({
			description: 'Earnings posted since the start of the UTC year, micro-USD',
		}),
		withdrawnThisYearMicroUsd: decimalString.meta({
			description:
				'Earnings withdrawn since the start of the UTC year, micro-USD',
		}),
		blockedMicroUsd: decimalString.meta({
			description:
				'Earnings held as blocked property by law and not released yet, micro-USD: earnings taken back from the lock plus held unposted earnings',
		}),
		payoutMinimumMicroUsd: decimalString.meta({
			description:
				"The organization's available earnings, summed over its host keys, are paid out automatically at least once a day at or above this, micro-USD; a runtime setting that can change",
		}),
		payoutReadiness: payoutReadinessSchema,
		taxStatus: hostTaxStatusSchema,
		withdrawal: hostWithdrawalStatusSchema.meta({
			description: 'Whether the available earnings can be paid out on request',
		}),
	})
);

export type HostEarningsSummaryDto = z.input<typeof hostEarningsSummarySchema>;

const hostPostingChargeSchema = contract(
	'HostPostingCharge',
	z.object({
		chargeId: z.uuid(),
		kind: chargeKindSchema,
		workloadId: z.string().nullable(),
		amountMicroUsd: decimalString,
	})
);

export type HostPostingChargeDto = z.input<typeof hostPostingChargeSchema>;

const hostPostingSchema = contract(
	'HostPosting',
	z.object({
		id: z.uuid(),
		machineId: z.uuid().nullable(),
		hostAddress: evmAddress,
		amountMicroUsd: decimalString,
		unlockAt: z.iso.datetime(),
		status: earningsPostingStatusSchema,
		postedAt: nullableTimestamp,
		charges: z.array(hostPostingChargeSchema),
	})
);

export const hostPostingPageSchema = cursorPage(
	'HostPostingPage',
	hostPostingSchema
);

export type HostPostingPageDto = z.input<typeof hostPostingPageSchema>;

const hostMachineEarningsSchema = contract(
	'HostMachineEarnings',
	z.object({
		machineId: z.uuid(),
		postedMicroUsd: decimalString.meta({
			description:
				'Everything posted to the payouts contract for work this machine did, micro-USD',
		}),
	})
);

export type HostMachineEarningsDto = z.input<typeof hostMachineEarningsSchema>;

export const hostMachineEarningsListSchema = contract(
	'HostMachineEarningsList',
	z.object({
		items: z.array(hostMachineEarningsSchema).meta({
			description: 'One entry per machine that has posted earnings',
		}),
	})
);

export type HostMachineEarningsListDto = z.input<
	typeof hostMachineEarningsListSchema
>;

const hostReductionSchema = contract(
	'HostReduction',
	z.object({
		id: z.uuid(),
		hostAddress: evmAddress,
		amountMicroUsd: decimalString.meta({
			description: 'What was asked to be taken from locked earnings, micro-USD',
		}),
		reducedMicroUsd: decimalString.nullable().meta({
			description:
				'What the payouts contract really took, micro-USD; null until the reduction has settled on chain',
		}),
		settledAt: nullableTimestamp,
		reason: earningsReductionReasonSchema,
		ref: z.string(),
		chargeIds: z.array(z.uuid()),
		customerRefundId: z.uuid().nullable(),
		createdAt: z.iso.datetime(),
	})
);

export const hostReductionPageSchema = cursorPage(
	'HostReductionPage',
	hostReductionSchema
);

export type HostReductionPageDto = z.input<typeof hostReductionPageSchema>;

const hostOffsetSchema = contract(
	'HostOffset',
	z.object({
		id: z.uuid(),
		amountMicroUsd: decimalString.meta({
			description:
				"Taken back from the organization's next postings because it could not be taken from locked earnings, micro-USD",
		}),
		remainingMicroUsd: decimalString.meta({
			description: 'Still to be netted from later postings, micro-USD',
		}),
		reason: earningsReductionReasonSchema,
		earningsReductionId: z.uuid().nullable().meta({
			description:
				'The reduction of locked earnings this offset is the rest of; null when nothing was locked',
		}),
		customerRefundId: z.uuid().nullable(),
		chargeIds: z.array(z.uuid()),
		createdAt: z.iso.datetime(),
		expiresAt: z.iso.datetime().meta({
			description: 'What is not netted by then is no longer taken',
		}),
	})
);

export const hostOffsetPageSchema = cursorPage(
	'HostOffsetPage',
	hostOffsetSchema
);

export type HostOffsetPageDto = z.input<typeof hostOffsetPageSchema>;

const hostWithdrawalSchema = contract(
	'HostEarningsWithdrawal',
	z.object({
		id: z.uuid(),
		hostAddress: evmAddress,
		payoutAddress: evmAddress,
		amountMicroUsd: decimalString.meta({
			description: 'What reached the payout address, micro-USD',
		}),
		relayFeeMicroUsd: decimalString,
		source: hostWithdrawalSourceSchema,
		transactionHash: z.string(),
		at: z.iso.datetime(),
	})
);

export const hostWithdrawalPageSchema = cursorPage(
	'HostEarningsWithdrawalPage',
	hostWithdrawalSchema
);

export type HostWithdrawalPageDto = z.input<typeof hostWithdrawalPageSchema>;

export const listHostEarningsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	limit: pageLimit(HOST_EARNINGS_PAGE_QUERY),
	from: dateTimeCodec.optional().meta({
		description:
			'Leaves out entries that ended before this instant: a posting unlocked before it, a reduction or offset created before it, a withdrawal made before it',
	}),
	to: dateTimeCodec.optional().meta({
		description:
			'Leaves out entries that started after this instant: a posting recorded on chain after it, a reduction or offset created after it, a withdrawal made after it',
	}),
});

export type ListHostEarningsQueryDto = z.output<
	typeof listHostEarningsQuerySchema
>;

export const listHostPostingsQuerySchema = listHostEarningsQuerySchema.extend({
	machineId: z.uuid().optional().meta({
		description: 'Only postings for work this machine did',
	}),
});

export type ListHostPostingsQueryDto = z.output<
	typeof listHostPostingsQuerySchema
>;
