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
import type { Environment } from '../entities/environment.entity';

type PinTerms = Pick<
	PlacementRequestDto,
	'interruptible' | 'allowContainerIsolation'
>;

type ChosenMachine = Pick<
	Environment,
	'machineId' | 'acceptsContainerIsolation'
>;

export function pinned(
	machineId: string,
	{ interruptible, allowContainerIsolation = false }: PinTerms
): PlacementRequestDto {
	return placementRequestSchema.parse({
		kind: PlacementKind.PINNED,
		machineId,
		interruptible,
		allowContainerIsolation,
	});
}

export function preferredPlacement({
	locations,
	...preferences
}: PlacementPreferences): PlacementRequestDto {
	return placementRequestSchema.parse({
		...preferences,
		kind: PlacementKind.FLEXIBLE,
		locations: locations.length > 0 ? locations : undefined,
	});
}

export function placementOn(
	machineId: string | null,
	chosen: ChosenMachine,
	preferences: PlacementPreferences
): PlacementRequestDto {
	if (!machineId) return preferredPlacement(preferences);
	return pinned(machineId, {
		interruptible: preferences.interruptible,
		allowContainerIsolation:
			preferences.allowContainerIsolation ||
			(chosen.machineId === machineId && chosen.acceptsContainerIsolation),
	});
}
