/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	BillingRestriction,
	billingRestrictionSchema,
} from '../../billing/enums/billing-restriction.enum';
import { machineUnavailableReasonSchema } from '../../marketplace/enums/machine-unavailable-reason.enum';
import { automaticPaymentsRequiredErrorSchema } from '../../settlement/dto/vouchers/automatic-payments.dto';
import { WorkloadPlacementErrorCode } from '../enums/workload-placement-error-code.enum';
import { placementAlternativeSchema, quoteSchema } from './quote.dto';

export const machineUnavailableErrorSchema = contract(
	'MachineUnavailableError',
	z.object({
		code: z.literal(WorkloadPlacementErrorCode.MACHINE_UNAVAILABLE),
		message: z.string(),
		machineId: z.uuid(),
		reason: machineUnavailableReasonSchema,
		alternatives: z.array(placementAlternativeSchema),
	})
);

export const priceChangedErrorSchema = contract(
	'PriceChangedError',
	z.object({
		code: z.literal(WorkloadPlacementErrorCode.PRICE_CHANGED),
		message: z.string(),
		quote: quoteSchema,
	})
);

export const priceAboveMaximumErrorSchema = contract(
	'PriceAboveMaximumError',
	z.object({
		code: z.literal(WorkloadPlacementErrorCode.PRICE_ABOVE_MAXIMUM),
		message: z.string(),
		hourlyPriceMicroUsd: z.string(),
		maxHourlyPriceMicroUsd: z.string(),
	})
);

export type PlacementErrorSchema =
	| typeof machineUnavailableErrorSchema
	| typeof priceChangedErrorSchema
	| typeof priceAboveMaximumErrorSchema;

const billingRestrictedErrorSchema = contract(
	'BillingRestrictedError',
	z.object({
		code: billingRestrictionSchema.meta({
			example: BillingRestriction.INSUFFICIENT_CREDIT,
		}),
		message: z.string(),
		requiredMicroUsd: z.string().meta({
			description:
				'What the balance or budget must hold before the sandbox may start',
		}),
		availableMicroUsd: z.string().meta({
			description:
				'What the balance or budget holds: the free escrow balance less everything issued and unclaimed',
		}),
	})
);

export const paymentRequiredErrorSchema = z.discriminatedUnion('code', [
	billingRestrictedErrorSchema,
	automaticPaymentsRequiredErrorSchema,
]);
