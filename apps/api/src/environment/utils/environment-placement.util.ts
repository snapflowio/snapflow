/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import {
	type PlacementRequestDto,
	placementRequestSchema,
} from '../../workload/dto/placement.dto';
import type { PlacementPreferences } from '../dto/fields/placement-preferences.field';

export function pinned(
	machineId: string,
	interruptible: boolean | undefined
): PlacementRequestDto {
	return placementRequestSchema.parse({
		kind: PlacementKind.PINNED,
		machineId,
		interruptible,
	});
}

export function placementOn(
	machineId: string | null,
	preferences: PlacementPreferences
): PlacementRequestDto {
	return machineId
		? pinned(machineId, preferences.interruptible)
		: placementRequestSchema.parse({
				kind: PlacementKind.FLEXIBLE,
				locations:
					preferences.locations.length > 0 ? preferences.locations : undefined,
				interruptible: preferences.interruptible,
				allowContainerIsolation: preferences.allowContainerIsolation,
				maxHourlyPriceMicroUsd: preferences.maxHourlyPriceMicroUsd,
				minimumTier: preferences.minimumTier,
			});
}
