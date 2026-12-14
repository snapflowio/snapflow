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
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { flag } from '../../common/dto/fields/boolean.field';
import {
	basisPoints,
	nullableInteger,
} from '../../common/dto/fields/number.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { locationSchema, toLocationDto } from '../../location/dto/location.dto';
import type { Machine } from '../../machine/entities/machine.entity';
import { gpuTypeSchema } from '../../machine/enums/gpu-type.enum';
import {
	type BenchmarkState,
	benchmarkStateSchema,
} from '../../verification/enums/benchmark-state.enum';
import { MONTHLY_TRAFFIC_CAP_MINIMUM_GB } from '../constants/marketplace.constants';
import type { MachineListing } from '../entities/machine-listing.entity';
import { capacityUnitSchema } from '../enums/capacity-unit.enum';
import { listingVisibilitySchema } from '../enums/listing-visibility.enum';
import { machineCategorySchema } from '../enums/machine-category.enum';
import { machineTierSchema } from '../enums/machine-tier.enum';
import type { MachineUtilization } from '../queries/machine-utilization.query';
import { offeredToRenters } from '../utils/listings/listing-offer.util';
import { OFFERED_TO_RENTERS_DESCRIPTION } from './machine-marketplace-status.dto';
import { type PriceCardDto, priceCardSchema } from './price-card.dto';

const INTERRUPTIBLE_ENABLED_DESCRIPTION =
	'Let interruptible sandboxes use idle capacity; they stop when on-demand sandboxes need it';

export const hostMachineListingSchema = contract(
	'HostMachineListing',
	z.object({
		visibility: listingVisibilitySchema,
		version: z
			.int()
			.meta({ description: 'Send as If-Match to change the listing' }),
		currentPriceCardId: z.uuid().nullable(),
		gpuOnly: flag('Rent the machine only to GPU sandboxes'),
		interruptibleEnabled: flag(INTERRUPTIBLE_ENABLED_DESCRIPTION),
		monthlyTrafficCapGb: nullableInteger.meta({
			description:
				'Monthly traffic cap, GB, after which the machine takes no new sandboxes',
		}),
		trafficCapReachedAt: nullableTimestamp,
		trafficMonth: z.string().nullable().meta({
			description:
				'Calendar month, YYYY-MM in UTC, of the traffic counter the cap is checked against',
		}),
		trafficBytes: z.string().nullable().meta({
			description:
				'Bytes the machine reported for trafficMonth; the cap compares it with monthlyTrafficCapGb in decimal GB',
		}),
		updatedAt: z.iso.datetime(),
	})
);

export type HostMachineListingDto = z.input<typeof hostMachineListingSchema>;

export function toHostMachineListingDto(
	listing: MachineListing
): HostMachineListingDto {
	return {
		visibility: listing.visibility,
		version: listing.version,
		currentPriceCardId: listing.currentPriceCardId,
		gpuOnly: listing.gpuOnly,
		interruptibleEnabled: listing.interruptibleEnabled,
		monthlyTrafficCapGb: listing.monthlyTrafficCapGb,
		trafficCapReachedAt: toIsoStringOrNull(listing.trafficCapReachedAt),
		trafficMonth: listing.trafficMonth,
		trafficBytes: listing.trafficBytes,
		updatedAt: listing.updatedAt.toISOString(),
	};
}

const rentedCapacitySchema = contract(
	'RentedCapacity',
	z.object({
		basisPoints: basisPoints(
			'Share of listed capacity rented in the window, basis points'
		),
		unitHours: z.number().nonnegative().meta({
			description:
				'Capacity rented in the window, in unit-hours: GPU-hours for GPU machines, vCPU-hours otherwise',
		}),
	})
);

export const machineUtilizationSchema = contract(
	'MachineUtilization',
	z.object({
		unit: capacityUnitSchema.meta({
			description:
				'What utilization counts: GPUs for GPU machines, vCPUs otherwise',
		}),
		lastWeek: rentedCapacitySchema.nullable().meta({
			description: 'Rented in the last 7 days; null when not listed',
		}),
		lastMonth: rentedCapacitySchema.nullable().meta({
			description: 'Rented in the last 30 days; null when not listed',
		}),
	})
);

export const hostMachineSchema = contract(
	'HostMachine',
	z.object({
		machineId: z.uuid(),
		name: z.string(),
		location: locationSchema.nullable(),
		tier: machineTierSchema,
		tierReasons: z.array(z.string()),
		category: machineCategorySchema.nullable(),
		cpuModel: z.string().nullable(),
		vcpu: nullableInteger,
		memoryGiB: nullableInteger,
		diskGiB: nullableInteger,
		gpuType: gpuTypeSchema.nullable(),
		gpuCount: z.int(),
		gpuMemoryGiB: z.int(),
		measuredAt: nullableTimestamp,
		latestBenchmarkState: benchmarkStateSchema.nullable(),
		fingerprintConflict: z.boolean(),
		offered: flag(OFFERED_TO_RENTERS_DESCRIPTION),
		listedSince: nullableTimestamp.meta({
			description:
				'Since when renters have been able to place sandboxes on this machine; null while they cannot',
		}),
		restrictedAt: nullableTimestamp,
		restrictionReason: z.string().nullable(),
		listing: hostMachineListingSchema,
		currentPriceCard: priceCardSchema.nullable(),
		utilization: machineUtilizationSchema,
	})
);

export type HostMachineDto = z.input<typeof hostMachineSchema>;

interface HostMachineParts {
	machine: Machine;
	listing: MachineListing;
	currentPriceCard: PriceCardDto | null;
	latestBenchmarkState: BenchmarkState | null;
	utilization: MachineUtilization;
}

export function toHostMachineDto(parts: HostMachineParts): HostMachineDto {
	const { machine } = parts;
	return {
		machineId: machine.id,
		name: machine.name,
		location: toLocationDto(machine),
		tier: machine.tier,
		tierReasons: machine.tierReasons,
		category: machine.category,
		cpuModel: machine.cpuModel,
		vcpu: machine.measuredVcpu,
		memoryGiB: machine.measuredMemoryGib,
		diskGiB: machine.measuredDiskGib,
		gpuType: machine.gpuType,
		gpuCount: machine.gpuCount,
		gpuMemoryGiB: machine.gpuMemoryGib,
		measuredAt: toIsoStringOrNull(machine.measuredAt),
		latestBenchmarkState: parts.latestBenchmarkState,
		fingerprintConflict: machine.fingerprintConflict,
		offered: offeredToRenters(machine, parts.listing),
		listedSince: toIsoStringOrNull(machine.listedSince),
		restrictedAt: toIsoStringOrNull(machine.restrictedAt),
		restrictionReason: machine.restrictionReason,
		listing: toHostMachineListingDto(parts.listing),
		currentPriceCard: parts.currentPriceCard,
		utilization: parts.utilization,
	};
}

export const hostMachinePageSchema = cursorPage(
	'HostMachinePage',
	hostMachineSchema
);

export type HostMachinePageDto = z.input<typeof hostMachinePageSchema>;

export const updateMachineListingSchema = contract(
	'UpdateMachineListing',
	z.strictObject({
		visibility: listingVisibilitySchema,
		gpuOnly: z.boolean().optional().meta({
			description: 'Rent the machine only to sandboxes that use its GPUs',
		}),
		interruptibleEnabled: z
			.boolean()
			.optional()
			.meta({ description: INTERRUPTIBLE_ENABLED_DESCRIPTION }),
		monthlyTrafficCapGb: z
			.int()
			.min(MONTHLY_TRAFFIC_CAP_MINIMUM_GB)
			.nullable()
			.optional()
			.meta({
				description:
					'Monthly traffic cap, GB, after which the machine takes no new sandboxes; null removes it',
			}),
	})
);

export type UpdateMachineListingDto = z.output<
	typeof updateMachineListingSchema
>;
