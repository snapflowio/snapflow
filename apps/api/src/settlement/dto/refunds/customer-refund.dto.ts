/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { pageLimit } from '@snapflow/schemas/common/fields/query.field';
import {
	decimalString,
	positiveDecimalString,
} from '@snapflow/schemas/common/fields/string.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import {
	ADMIN_NOTE_MAX_LENGTH,
	CUSTOMER_REFUND_MAX_CHARGES,
	CUSTOMER_REFUND_QUERY,
} from '../../constants/earnings.constants';
import type { CustomerRefund } from '../../entities/refunds/customer-refund.entity';
import type { CustomerRefundLine } from '../../entities/refunds/customer-refund-line.entity';
import { customerRefundReasonSchema } from '../../enums/refunds/customer-refund-reason.enum';
import { customerRefundRemedySchema } from '../../enums/refunds/customer-refund-remedy.enum';
import {
	CustomerRefundStatus,
	customerRefundStatusSchema,
} from '../../enums/refunds/customer-refund-status.enum';
import { bytes32Hex, evmAddress } from '../fields/evm.field';
import { safeTransactionBatchSchema } from '../safe/safe-transaction-batch.dto';

export const createCustomerRefundSchema = contract(
	'CreateCustomerRefund',
	z
		.strictObject({
			organizationId: z.uuid().meta({ description: 'The customer team' }),
			chargeIds: z
				.array(z.uuid())
				.nonempty()
				.max(CUSTOMER_REFUND_MAX_CHARGES)
				.optional()
				.meta({
					description:
						"Payment channel charges the refund is for, oldest first; each gives back at most what was collected for it and not refunded before, and the refund's host part comes from the hosts that supplied them",
				}),
			amountMicroUsd: positiveDecimalString.optional().meta({
				description:
					'Amount to refund, micro-USD; defaults to everything collected for the charges and not refunded yet',
			}),
			reason: customerRefundReasonSchema,
			note: z.string().trim().min(1).max(ADMIN_NOTE_MAX_LENGTH).meta({
				description: 'Why the refund was granted, kept with the record',
			}),
			remedy: customerRefundRemedySchema.meta({
				description:
					'refund sends USDC from the treasury to the team wallet; credit lowers what the team pays next',
			}),
		})
		.refine(
			({ chargeIds, amountMicroUsd }) =>
				chargeIds !== undefined || amountMicroUsd !== undefined,
			{ message: 'Name the charges, the amount or both' }
		)
);

export type CreateCustomerRefundDto = z.output<
	typeof createCustomerRefundSchema
>;

const customerRefundLineSchema = contract(
	'CustomerRefundLine',
	z.object({
		chargeId: z.uuid(),
		hostOrganizationId: z.uuid().nullable(),
		hostAddress: evmAddress.nullable(),
		amountMicroUsd: decimalString.meta({
			description: 'Part of the refund given back for this charge, micro-USD',
		}),
		supplyReleasedMicroUsd: decimalString.meta({
			description:
				"Taken off the host's unposted earnings for this charge, micro-USD",
		}),
		reclaimedMicroUsd: decimalString.meta({
			description:
				'Taken back from earnings already posted to the host, by a reduction of locked earnings or an offset, micro-USD',
		}),
	})
);

export const customerRefundSchema = contract(
	'CustomerRefund',
	z.object({
		id: z.uuid(),
		organizationId: z.uuid(),
		chargeIds: z.array(z.uuid()),
		lines: z.array(customerRefundLineSchema).meta({
			description: 'What each charge gave back and what its host carried',
		}),
		amountMicroUsd: decimalString,
		unbilledMicroUsd: decimalString.meta({
			description:
				'Part that was collected above the metered usage and never billed; it is not a refund of billed usage',
		}),
		reason: customerRefundReasonSchema,
		remedy: customerRefundRemedySchema,
		hostReductionMicroUsd: decimalString.meta({
			description: 'Part taken back from the hosts that supplied the charges',
		}),
		marginMicroUsd: decimalString.meta({
			description: "Part Snapflow's margin pays",
		}),
		status: customerRefundStatusSchema,
		safeTransaction: safeTransactionBatchSchema.nullable().meta({
			description:
				'Safe Transaction Builder batch for the treasury Safe that pays the refund; null for a credit and once the refund is paid or cancelled, so a batch is never executed twice',
		}),
		treasuryTransactionHash: bytes32Hex.nullable(),
		note: z.string().nullable(),
		requestedByUserId: z.uuid().nullable().meta({
			description:
				'The admin who granted it; null for a credit the metering made on its own',
		}),
		createdAt: z.iso.datetime(),
		paidAt: nullableTimestamp,
	})
);

export type CustomerRefundDto = z.input<typeof customerRefundSchema>;

export function toCustomerRefundDto(
	refund: CustomerRefund,
	lines: readonly CustomerRefundLine[]
): CustomerRefundDto {
	return {
		id: refund.id,
		organizationId: refund.customerOrganizationId,
		chargeIds: refund.chargeIds,
		lines: lines.map((line) => ({
			chargeId: line.chargeId,
			hostOrganizationId: line.hostOrganizationId,
			hostAddress: line.hostAddress,
			amountMicroUsd: line.amountMicroUsd,
			supplyReleasedMicroUsd: line.supplyReleasedMicroUsd,
			reclaimedMicroUsd: line.reclaimedMicroUsd,
		})),
		amountMicroUsd: refund.amountMicroUsd,
		unbilledMicroUsd: refund.unbilledMicroUsd,
		reason: refund.reason,
		remedy: refund.remedy,
		hostReductionMicroUsd: refund.hostReductionMicroUsd,
		marginMicroUsd: refund.marginMicroUsd,
		status: refund.status,
		safeTransaction:
			refund.status === CustomerRefundStatus.AWAITING_TREASURY
				? refund.safeTransactionJson
				: null,
		treasuryTransactionHash: refund.treasuryTxHash,
		note: refund.note,
		requestedByUserId: refund.requestedByUserId,
		createdAt: refund.createdAt.toISOString(),
		paidAt: toIsoStringOrNull(refund.paidAt),
	};
}

export const cancelCustomerRefundSchema = contract(
	'CancelCustomerRefund',
	z.strictObject({
		safeNonce: z.int().min(0).nullable().meta({
			description:
				'The treasury Safe nonce the refund batch was proposed with, or null when the batch was never proposed on the Safe; a proposed batch must be rejected on the Safe first, so the Safe has moved past that nonce and the batch can never be executed',
		}),
	})
);

export type CancelCustomerRefundDto = z.output<
	typeof cancelCustomerRefundSchema
>;

export const customerRefundPageSchema = cursorPage(
	'CustomerRefundPage',
	customerRefundSchema
);

export type CustomerRefundPageDto = z.input<typeof customerRefundPageSchema>;

export const listCustomerRefundsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	organizationId: z.uuid().optional(),
	status: customerRefundStatusSchema.optional(),
	limit: pageLimit(CUSTOMER_REFUND_QUERY),
});

export type ListCustomerRefundsQueryDto = z.output<
	typeof listCustomerRefundsQuerySchema
>;
