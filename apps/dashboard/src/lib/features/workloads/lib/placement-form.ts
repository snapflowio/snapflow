/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MachineTier, type PlacementPreferences } from '@snapflow/api-client';
import { PLACEMENT_LOCATION_LIMIT } from '@snapflow/schemas/location/constants/location.constants';
import * as z from 'zod';
import {
	MACHINE_TIER_LABELS,
	MACHINE_TIER_ORDER,
} from '#lib/features/listings/lib/listing-format.ts';
import { formatUsdcInput, usdInputToMicroUsd } from '#lib/utils/usd.ts';

const ANY_TIER = '';

export const MACHINE_REQUIRED_MESSAGE = 'Select a machine';
export const ANY_TIER_LABEL = 'Any tier';
export const TIER_OPTIONS = [
	{ value: ANY_TIER, label: ANY_TIER_LABEL },
	...MACHINE_TIER_ORDER.filter((tier) => tier !== MachineTier.Private).map(
		(tier) => ({ value: tier, label: `${MACHINE_TIER_LABELS[tier]} or better` })
	),
];

export const INVALID_PRICE_MESSAGE =
	'Enter a USD amount with at most six decimal places';

export function isMaxHourlyPrice(value: string): boolean {
	return value.trim() === '' || usdInputToMicroUsd(value) !== null;
}

export const placementPreferenceFields = {
	locations: z.array(z.string()).max(PLACEMENT_LOCATION_LIMIT),
	interruptible: z.boolean(),
	allowContainerIsolation: z.boolean(),
	minimumTier: z.union([z.literal(ANY_TIER), z.enum(MachineTier)]),
	maxHourlyPriceUsd: z.string().refine(isMaxHourlyPrice, INVALID_PRICE_MESSAGE),
};

export type PlacementPreferenceField = keyof typeof placementPreferenceFields;

type PlacementPreferenceValues = {
	[Field in PlacementPreferenceField]: z.output<
		(typeof placementPreferenceFields)[Field]
	>;
};

export function placementPreferenceValues(
	preferences: PlacementPreferences | null
): PlacementPreferenceValues {
	return {
		locations: preferences?.locations ?? [],
		interruptible: preferences?.interruptible ?? false,
		allowContainerIsolation: preferences?.allowContainerIsolation ?? false,
		minimumTier: preferences?.minimumTier ?? ANY_TIER,
		maxHourlyPriceUsd: preferences?.maxHourlyPriceMicroUsd
			? formatUsdcInput(BigInt(preferences.maxHourlyPriceMicroUsd))
			: '',
	};
}

export function maxHourlyPriceMicroUsd(value: string): string | undefined {
	return usdInputToMicroUsd(value) ?? undefined;
}

export function placementPreferences(
	value: PlacementPreferenceValues
): PlacementPreferences {
	return {
		locations: value.locations,
		interruptible: value.interruptible,
		allowContainerIsolation: value.allowContainerIsolation,
		minimumTier: value.minimumTier || undefined,
		maxHourlyPriceMicroUsd: maxHourlyPriceMicroUsd(value.maxHourlyPriceUsd),
	};
}
