/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	decimalString,
	positiveDecimalString,
} from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { CONSUMPTION_TAX_REMITTANCE } from '../constants/consumption-tax-report.constants';
import type { ConsumptionTaxRemittance } from '../entities/consumption-tax-remittance.entity';
import { consumptionTaxQuarterParamsSchema } from './consumption-tax-report.dto';

const note = z
	.string()
	.trim()
	.min(1)
	.max(CONSUMPTION_TAX_REMITTANCE.NOTE_MAX_LENGTH);

export const recordConsumptionTaxRemittanceSchema = contract(
	'RecordConsumptionTaxRemittance',
	z.strictObject({
		amountMicroUsd: positiveDecimalString.meta({
			description:
				'VAT of the filed return this payment settles, micro-USD as it was charged; at most what the return still owes',
		}),
		paymentReference: z
			.string()
			.trim()
			.min(1)
			.max(CONSUMPTION_TAX_REMITTANCE.PAYMENT_REFERENCE_MAX_LENGTH)
			.meta({
				description:
					'Reference of the payment to the tax authority, such as the bank transfer or return reference; the same reference for the same quarter is recorded once, and can be used again after the payment was reversed',
			}),
		note: note.optional(),
	})
);

export type RecordConsumptionTaxRemittanceDto = z.output<
	typeof recordConsumptionTaxRemittanceSchema
>;

export const reverseConsumptionTaxRemittanceSchema = contract(
	'ReverseConsumptionTaxRemittance',
	z.strictObject({
		note: note.meta({
			description: 'Why the recorded payment is wrong',
		}),
	})
);

export type ReverseConsumptionTaxRemittanceDto = z.output<
	typeof reverseConsumptionTaxRemittanceSchema
>;

export const consumptionTaxRemittanceParamsSchema =
	consumptionTaxQuarterParamsSchema.extend({ remittanceId: z.uuid() });

export type ConsumptionTaxRemittanceParamsDto = z.output<
	typeof consumptionTaxRemittanceParamsSchema
>;

export const consumptionTaxRemittanceSchema = contract(
	'ConsumptionTaxRemittance',
	z.object({
		id: z.uuid(),
		quarter: z.string(),
		amountMicroUsd: decimalString,
		paymentReference: z.string(),
		note: z.string().nullable(),
		recordedByUserId: z.uuid().nullable(),
		reversesRemittanceId: z.uuid().nullable().meta({
			description:
				'Set on a reversing row: the recorded payment it takes back. Its amount returns to the VAT liability',
		}),
		reversedByRemittanceId: z.uuid().nullable().meta({
			description:
				'Set on a recorded payment that was reversed: the row that took it back. A reversed payment counts as not paid',
		}),
		createdAt: z.iso.datetime(),
	})
);

export type ConsumptionTaxRemittanceDto = z.input<
	typeof consumptionTaxRemittanceSchema
>;

export const consumptionTaxRemittancesSchema = contract(
	'ConsumptionTaxRemittances',
	z.object({
		quarter: z.string(),
		filedAt: z.iso.datetime().nullable().meta({
			description:
				'When the return of the quarter was filed; payments can be recorded only for a filed return',
		}),
		chargedMicroUsd: decimalString.meta({
			description:
				'VAT the return of the quarter declares (the quarter plus corrections to earlier quarters), micro-USD; frozen once filed, provisional before',
		}),
		remittedMicroUsd: decimalString.meta({
			description:
				'VAT of the return recorded as paid, without reversed payments, micro-USD',
		}),
		outstandingMicroUsd: decimalString.meta({
			description: 'VAT of the return not recorded as paid yet, micro-USD',
		}),
		openLiabilityMicroUsd: decimalString.meta({
			description:
				'VAT charged and not recorded as paid over all quarters, micro-USD; it is kept out of the spendable margin',
		}),
		dueMicroUsd: decimalString.meta({
			description:
				'The most a new payment may record for this quarter, micro-USD: the smaller of what the return still owes and the open liability, zero while the return is not filed',
		}),
		items: z.array(consumptionTaxRemittanceSchema).meta({
			description:
				'Payments and reversals recorded for the quarter, oldest first',
		}),
	})
);

export type ConsumptionTaxRemittancesDto = z.input<
	typeof consumptionTaxRemittancesSchema
>;

export function toConsumptionTaxRemittanceDto(
	remittance: ConsumptionTaxRemittance,
	reversedByRemittanceId: string | null
): ConsumptionTaxRemittanceDto {
	return {
		id: remittance.id,
		quarter: remittance.quarter,
		amountMicroUsd: remittance.amountMicroUsd,
		paymentReference: remittance.paymentReference,
		note: remittance.note,
		recordedByUserId: remittance.recordedByUserId,
		reversesRemittanceId: remittance.reversesRemittanceId,
		reversedByRemittanceId,
		createdAt: remittance.createdAt.toISOString(),
	};
}
