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
import { locationCode } from '../../../location/dto/fields/location-code.field';
import { machineTierSchema } from '../../../marketplace/enums/machine-tier.enum';

const PLACEMENT_DESCRIPTIONS = {
	locations:
		'Continents (e.g. europe) or ISO 3166-1 alpha-2 countries (e.g. DE) automatic placement may use, most preferred first; empty places services on the best machine nearest to the caller',
	interruptible:
		"Run on hosts' idle capacity at the interruptible price; services stop when an on-demand workload needs the capacity",
	allowContainerIsolation:
		'Also place services on machines without hardware virtualization, which run them as containers isolated by gVisor instead of virtual machines',
	maxHourlyPriceMicroUsd: 'Highest all-in hourly price accepted, in micro-USD',
} as const;

export const placementPreferencesInputSchema = contract(
	'PlacementPreferencesInput',
	z.strictObject({
		locations: z
			.array(locationCode)
			.max(PLACEMENT_LOCATION_LIMIT)
			.default([])
			.meta({
				example: ['DE', 'europe'],
				description: PLACEMENT_DESCRIPTIONS.locations,
			}),
		interruptible: z
			.boolean()
			.default(false)
			.meta({ description: PLACEMENT_DESCRIPTIONS.interruptible }),
		allowContainerIsolation: z
			.boolean()
			.default(false)
			.meta({ description: PLACEMENT_DESCRIPTIONS.allowContainerIsolation }),
		maxHourlyPriceMicroUsd: decimalString
			.optional()
			.meta({ description: PLACEMENT_DESCRIPTIONS.maxHourlyPriceMicroUsd }),
		minimumTier: machineTierSchema.optional(),
	})
);

export type PlacementPreferences = z.output<
	typeof placementPreferencesInputSchema
>;

export const placementPreferencesSchema = contract(
	'PlacementPreferences',
	z.object({
		locations: z
			.array(z.string())
			.meta({ description: PLACEMENT_DESCRIPTIONS.locations }),
		interruptible: z
			.boolean()
			.meta({ description: PLACEMENT_DESCRIPTIONS.interruptible }),
		allowContainerIsolation: z
			.boolean()
			.meta({ description: PLACEMENT_DESCRIPTIONS.allowContainerIsolation }),
		maxHourlyPriceMicroUsd: z
			.string()
			.optional()
			.meta({ description: PLACEMENT_DESCRIPTIONS.maxHourlyPriceMicroUsd }),
		minimumTier: machineTierSchema.optional(),
	})
);

export const DEFAULT_PLACEMENT_PREFERENCES: PlacementPreferences =
	placementPreferencesInputSchema.parse({});
