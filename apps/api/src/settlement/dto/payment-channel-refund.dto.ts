/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import type { PaymentChannelRefund } from '../entities/payment-channel-refund.entity';
import type { refundsDue } from '../queries/refunds-due.query';
import { bytes32Hex, evmAddress } from './fields/evm.field';

type RefundDue = Awaited<ReturnType<typeof refundsDue>>[number];

const refundTransactionHash = bytes32Hex.meta({
	description: 'Hash of the fee wallet transaction that paid the refund',
});

export const refundDueSchema = contract(
	'RefundDue',
	z.object({
		paymentChannelId: z.uuid(),
		customerOrganizationId: z.uuid(),
		customerOrganizationName: z.string(),
		customerAddress: evmAddress.meta({
			description: 'The funding wallet to send the refund to',
		}),
		dueMicroUsd: decimalString.meta({
			description: 'What the channel still owes the customer, micro-USD',
		}),
		refundedMicroUsd: decimalString.meta({
			description: 'What was already refunded on the channel, micro-USD',
		}),
		endedAt: z.iso.datetime().meta({
			description: 'When the last charge of the channel ended',
		}),
	})
);

export type RefundDueDto = z.input<typeof refundDueSchema>;

export function toRefundDueDto(due: RefundDue): RefundDueDto {
	return {
		paymentChannelId: due.paymentChannelId,
		customerOrganizationId: due.customerOrganizationId,
		customerOrganizationName: due.customerOrganizationName,
		customerAddress: due.customerAddress,
		dueMicroUsd: due.dueMicroUsd.toString(),
		refundedMicroUsd: due.refundedMicroUsd.toString(),
		endedAt: due.endedAt.toISOString(),
	};
}

export const recordPaymentChannelRefundSchema = contract(
	'RecordPaymentChannelRefund',
	z.strictObject({
		transactionHash: refundTransactionHash,
		dueMicroUsd: decimalString.meta({
			description:
				'The amount due the admin saw and sent, micro-USD; rejected if the channel now owes a different amount',
		}),
	})
);

export type RecordPaymentChannelRefundDto = z.output<
	typeof recordPaymentChannelRefundSchema
>;

export const paymentChannelRefundSchema = contract(
	'PaymentChannelRefund',
	z.object({
		id: z.uuid(),
		paymentChannelId: z.uuid(),
		amountMicroUsd: decimalString.meta({
			description: 'The refunded amount, micro-USD',
		}),
		transactionHash: refundTransactionHash,
		refundedByUserId: z.uuid().nullable().meta({
			description: 'The admin who recorded the refund',
		}),
		refundedAt: z.iso.datetime(),
	})
);

export type PaymentChannelRefundDto = z.input<
	typeof paymentChannelRefundSchema
>;

export function toPaymentChannelRefundDto(
	refund: PaymentChannelRefund
): PaymentChannelRefundDto {
	return {
		id: refund.id,
		paymentChannelId: refund.paymentChannelId,
		amountMicroUsd: refund.amountMicroUsd,
		transactionHash: refund.transactionHash,
		refundedByUserId: refund.refundedByUserId,
		refundedAt: refund.refundedAt.toISOString(),
	};
}
