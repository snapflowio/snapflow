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
import { PLACEMENT_LOCATION_LIMIT } from '@snapflow/schemas/location/constants/location.constants';
import * as z from 'zod';
import { toIsoStringOrUndefined } from '../../common/utils/time.util';
import { locationCode } from '../../location/dto/fields/location-code.field';
import { machineCategorySchema } from '../../marketplace/enums/machine-category.enum';
import { machineTierSchema } from '../../marketplace/enums/machine-tier.enum';
import {
	PlacementKind,
	placementKindSchema,
} from '../../marketplace/enums/placement-kind.enum';
import { PLACEMENT_GPU_MEMORY_GIB } from '../../placement/constants/placement.constants';
import type { Sandbox } from '../entities/sandbox.entity';
import {
	WhenMachineUnavailable,
	whenMachineUnavailableSchema,
} from '../enums/when-machine-unavailable.enum';

const maxHourlyPriceMicroUsd = decimalString.optional();

const PLACEMENT_REQUEST_MESSAGES = {
	MACHINE_REQUIRED: 'Required for pinned placement',
	PINNED_ONLY: 'Only accepted for pinned placement',
	FLEXIBLE_ONLY: 'Only accepted for flexible placement',
	MAXIMUM_PRICE_ONLY:
		'Only accepted for flexible placement or a whole-machine rental',
} as const;

const sandboxPlacementRequestFields = z.strictObject({
	kind: placementKindSchema,
	machineId: z.uuid().optional().meta({
		description: 'Machine to pin the sandbox to; required for pinned placement',
	}),
	expectedPriceCardId: z.uuid().optional().meta({
		description:
			'Price card the caller accepted; a different current card fails with price_changed',
	}),
	category: machineCategorySchema.optional(),
	locations: z
		.array(locationCode)
		.nonempty()
		.max(PLACEMENT_LOCATION_LIMIT)
		.optional()
		.meta({
			example: ['DE', 'europe'],
			description:
				'Continents (e.g. europe) or ISO 3166-1 alpha-2 countries (e.g. DE) the sandbox may run in, most preferred first; omitted places it on the best machine nearest to the caller',
		}),
	ownMachinesOnly: z.boolean().optional().meta({
		default: false,
		description:
			"Place the sandbox only on the organization's own machines; machine time on them is free and does not count against quotas, while network traffic through Snapflow edges is still billed",
	}),
	wholeMachine: z.boolean().optional().meta({
		default: false,
		description:
			"Rent the whole pinned machine at its machine price: the sandbox takes the machine's full offered shape, starts only while no other sandbox runs there, and keeps every other sandbox off it while it runs",
	}),
	minimumTier: machineTierSchema.optional(),
	minimumGpuMemoryGiB: z
		.int()
		.min(PLACEMENT_GPU_MEMORY_GIB.MINIMUM)
		.max(PLACEMENT_GPU_MEMORY_GIB.MAXIMUM)
		.optional()
		.meta({
			description:
				'Least memory of each GPU on the machine, in GiB; the sandbox is placed only on machines whose GPUs have at least this much',
		}),
	interruptible: z.boolean().optional().meta({
		default: false,
		description:
			"Run on hosts' idle capacity at the interruptible price; the sandbox is stopped and archived when an on-demand sandbox needs the capacity, and starts again on any machine",
	}),
	maxHourlyPriceMicroUsd: maxHourlyPriceMicroUsd.meta({
		description:
			'Highest all-in hourly price accepted, in micro-USD; flexible placement or a whole-machine rental',
	}),
});

type PlacementRequestField = keyof z.output<
	typeof sandboxPlacementRequestFields
>;

const PINNED_ONLY_FIELDS = [
	'machineId',
	'expectedPriceCardId',
] as const satisfies readonly PlacementRequestField[];

const FLEXIBLE_ONLY_FIELDS = [
	'category',
	'locations',
	'ownMachinesOnly',
	'minimumTier',
	'interruptible',
] as const satisfies readonly PlacementRequestField[];

type RejectedField = readonly [PlacementRequestField, string];

function rejectedFields(
	placement: z.output<typeof sandboxPlacementRequestFields>
): RejectedField[] {
	if (placement.kind === PlacementKind.FLEXIBLE) {
		return PINNED_ONLY_FIELDS.map((field) => [
			field,
			PLACEMENT_REQUEST_MESSAGES.PINNED_ONLY,
		]);
	}
	const flexibleOnly = FLEXIBLE_ONLY_FIELDS.map(
		(field): RejectedField => [field, PLACEMENT_REQUEST_MESSAGES.FLEXIBLE_ONLY]
	);
	return placement.wholeMachine
		? flexibleOnly
		: [
				...flexibleOnly,
				[
					'maxHourlyPriceMicroUsd',
					PLACEMENT_REQUEST_MESSAGES.MAXIMUM_PRICE_ONLY,
				],
			];
}

export const sandboxPlacementRequestSchema = contract(
	'SandboxPlacementRequest',
	sandboxPlacementRequestFields.superRefine((placement, context) => {
		if (
			placement.kind === PlacementKind.PINNED &&
			placement.machineId === undefined
		) {
			context.addIssue({
				code: 'custom',
				path: ['machineId'],
				message: PLACEMENT_REQUEST_MESSAGES.MACHINE_REQUIRED,
			});
		}
		for (const [field, message] of rejectedFields(placement)) {
			if (placement[field] === undefined) continue;
			context.addIssue({ code: 'custom', path: [field], message });
		}
	})
);

export type SandboxPlacementRequestDto = z.output<
	typeof sandboxPlacementRequestSchema
>;

export const sandboxPlacementSchema = contract(
	'SandboxPlacement',
	z.object({
		kind: placementKindSchema,
		machineId: z.uuid().optional(),
		category: machineCategorySchema.optional(),
		locations: z.array(z.string()),
		ownMachinesOnly: z.boolean(),
		wholeMachine: z.boolean(),
		interruptible: z.boolean(),
		minimumTier: machineTierSchema.optional(),
		minimumGpuMemoryGiB: z.int().optional(),
		maxHourlyPriceMicroUsd: z.string().optional(),
		startWaitUntil: z.iso.datetime().optional(),
	})
);

export type SandboxPlacementDto = z.input<typeof sandboxPlacementSchema>;

export function toSandboxPlacementDto(sandbox: Sandbox): SandboxPlacementDto {
	return {
		kind: sandbox.placementKind,
		machineId: sandbox.pinnedMachineId ?? undefined,
		category: sandbox.placementCategory ?? undefined,
		locations: sandbox.placementLocations,
		ownMachinesOnly: sandbox.placementOwnMachinesOnly,
		wholeMachine: sandbox.placementWholeMachine,
		interruptible: sandbox.placementInterruptible,
		minimumTier: sandbox.placementMinimumTier ?? undefined,
		minimumGpuMemoryGiB: sandbox.placementMinimumGpuMemoryGib ?? undefined,
		maxHourlyPriceMicroUsd: sandbox.maxHourlyPriceMicroUsd ?? undefined,
		startWaitUntil: toIsoStringOrUndefined(sandbox.startWaitUntil),
	};
}

export const startSandboxSchema = contract(
	'StartSandbox',
	z.strictObject({
		whenMachineUnavailable: whenMachineUnavailableSchema
			.default(WhenMachineUnavailable.FAIL)
			.meta({
				description:
					'What a pinned sandbox does when its machine is full, offline, paused, draining or no longer offered',
			}),
		maxHourlyPriceMicroUsd: maxHourlyPriceMicroUsd.meta({
			description:
				'Highest all-in hourly price accepted when the sandbox moves, in micro-USD',
		}),
	})
);

export type StartSandboxDto = z.output<typeof startSandboxSchema>;

export const moveSandboxSchema = contract(
	'MoveSandbox',
	z.strictObject({
		machineId: z.uuid().optional().meta({
			description:
				'Machine to move to; omitted moves to the best matching machine',
		}),
		maxHourlyPriceMicroUsd: maxHourlyPriceMicroUsd.meta({
			description: 'Highest all-in hourly price accepted, in micro-USD',
		}),
	})
);

export type MoveSandboxDto = z.output<typeof moveSandboxSchema>;
