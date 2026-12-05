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
import { billingRestrictionSchema } from '../../billing/enums/billing-restriction.enum';
import { positiveInteger } from '../../common/dto/fields/number.field';
import { locationSchema } from '../../location/dto/location.dto';
import { MARKUP_BASIS_POINTS_DESCRIPTION } from '../../marketplace/constants/marketplace.constants';
import { machineUnavailableReasonSchema } from '../../marketplace/enums/machine-unavailable-reason.enum';
import { placementKindSchema } from '../../marketplace/enums/placement-kind.enum';
import { gpuTypePreferences, sandboxGpu } from './fields/resource.field';
import { sandboxPlacementRequestSchema } from './sandbox-placement.dto';

export const sandboxQuoteRequestSchema = contract(
	'SandboxQuoteRequest',
	z.strictObject({
		placement: sandboxPlacementRequestSchema,
		snapshot: z.string().optional().meta({
			description:
				'Snapshot (ID or name) whose resources are quoted; resources must then be omitted',
		}),
		cpu: positiveInteger.optional(),
		memory: positiveInteger.optional(),
		disk: positiveInteger.optional(),
		gpu: sandboxGpu.optional(),
		gpuType: gpuTypePreferences.optional(),
	})
);

export type SandboxQuoteRequestDto = z.output<typeof sandboxQuoteRequestSchema>;

export const sandboxPlacementAlternativeSchema = contract(
	'SandboxPlacementAlternative',
	z.object({
		machineId: z.uuid(),
		location: locationSchema.nullable(),
		priceCardId: z.uuid().optional(),
		hourlyPriceMicroUsd: z.string(),
		reliabilityBasisPoints: z.int(),
	})
);

export type SandboxPlacementAlternativeDto = z.input<
	typeof sandboxPlacementAlternativeSchema
>;

export const sandboxQuoteSchema = contract(
	'SandboxQuote',
	z.object({
		placementKind: placementKindSchema,
		wholeMachine: z.boolean().meta({
			description:
				'The quote rents the whole machine: the shape is its full offered shape and the price its machine price',
		}),
		available: z.boolean(),
		unavailableReason: machineUnavailableReasonSchema.optional(),
		billingRestriction: billingRestrictionSchema.optional(),
		eligibleMachineCount: z.int(),
		machineId: z.uuid().optional(),
		priceCardId: z.uuid().optional().meta({
			description:
				'Absent when the sandbox would run unpriced on a machine of its organization',
		}),
		hourlyPriceMicroUsd: z.string(),
		hostHourlyMicroUsd: z.string(),
		markupHourlyMicroUsd: z.string(),
		markupBasisPoints: z
			.int()
			.meta({ description: MARKUP_BASIS_POINTS_DESCRIPTION }),
		stoppedHourlyPriceMicroUsd: z.string(),
		dailyPriceMicroUsd: z.string(),
		monthlyPriceMicroUsd: z.string(),
		minimumFundingMicroUsd: z.string().meta({
			description:
				'What the spendable balance must hold before this sandbox may start: an hour of everything the organization would then be running',
		}),
		wholeMachineHourlyPriceMicroUsd: z.string().optional().meta({
			description:
				'All-in hourly price of renting the whole quoted machine; absent on a machine of the organization',
		}),
		priceLockDays: z.int(),
	})
);

export type SandboxQuoteDto = z.input<typeof sandboxQuoteSchema>;
