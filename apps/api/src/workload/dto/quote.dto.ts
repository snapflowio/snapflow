/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { VOLUME_SIZE_LIMITS } from '@snapflow/schemas/volume/constants/volume.constants';
import * as z from 'zod';
import { billingRestrictionSchema } from '../../billing/enums/billing-restriction.enum';
import { positiveInt32 } from '../../common/dto/fields/number.field';
import { publicLocationSchema } from '../../location/dto/location.dto';
import { CpuClass, cpuClassSchema } from '../../machine/enums/cpu-class.enum';
import { machineUnavailableReasonSchema } from '../../marketplace/enums/machine-unavailable-reason.enum';
import { placementKindSchema } from '../../marketplace/enums/placement-kind.enum';
import { guestCapabilitySchema } from '../enums/guest-capability.enum';
import { gpuTypePreferences, sandboxGpu } from './fields/resource.field';
import { placementRequestSchema } from './placement.dto';

export const quoteRequestSchema = contract(
	'QuoteRequest',
	z.strictObject({
		placement: placementRequestSchema,
		snapshot: z.string().optional().meta({
			description:
				'Snapshot (ID or name) whose resources are quoted; resources must then be omitted',
		}),
		cpu: positiveInt32.optional(),
		cpuClass: cpuClassSchema.default(CpuClass.DEDICATED),
		memory: positiveInt32.optional(),
		disk: positiveInt32.optional(),
		gpu: sandboxGpu.optional(),
		gpuType: gpuTypePreferences.optional(),
		capabilities: z.array(guestCapabilitySchema).optional().meta({
			description:
				'Guest platform capabilities it needs; only machines that supply them are quoted',
		}),
		volumeIds: z.array(z.string().nonempty()).optional().meta({
			description:
				'IDs or names of the volumes it mounts; their storage counts toward the minimum funding',
		}),
		newVolumeGiB: z
			.int()
			.min(VOLUME_SIZE_LIMITS.MINIMUM_GIB)
			.max(VOLUME_SIZE_LIMITS.MAXIMUM_CREATED_GIB)
			.optional()
			.meta({
				description:
					'Size of a new volume that is created with it; its storage counts toward the minimum funding',
			}),
	})
);

export type QuoteRequestDto = z.output<typeof quoteRequestSchema>;

export const placementAlternativeSchema = contract(
	'PlacementAlternative',
	z.object({
		machineId: z.uuid(),
		location: publicLocationSchema.nullable(),
		priceCardId: z.uuid().optional(),
		hourlyPriceMicroUsd: z.string(),
		reliabilityBasisPoints: z.int(),
		containerIsolation: z.boolean().meta({
			description:
				'Whether the machine runs workloads as containers isolated by gVisor instead of virtual machines',
		}),
	})
);

export type PlacementAlternativeDto = z.input<
	typeof placementAlternativeSchema
>;

export const quoteSchema = contract(
	'Quote',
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
			description: 'Absent when the machine has no price yet',
		}),
		hourlyPriceMicroUsd: z.string(),
		stoppedHourlyPriceMicroUsd: z.string(),
		dailyPriceMicroUsd: z.string(),
		monthlyPriceMicroUsd: z.string(),
		minimumFundingMicroUsd: z.string().meta({
			description:
				'What the spendable balance must hold before it may start: an hour of everything the organization would then be running, plus the reserve for the disks it keeps and the Snapflow storage it still owes',
		}),
		wholeMachineHourlyPriceMicroUsd: z.string().optional().meta({
			description:
				'All-in hourly price of renting the whole quoted machine; absent on a machine of the organization',
		}),
		priceLockDays: z.int(),
	})
);

export type QuoteDto = z.input<typeof quoteSchema>;
