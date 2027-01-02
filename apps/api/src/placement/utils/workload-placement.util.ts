/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MicroUsd } from '../../common/values/micro-usd.value';
import type { GeoPoint } from '../../location/types/geo-location.types';
import { geoPoint } from '../../location/utils/geo-distance.util';
import {
	locationConstraintCode,
	parseLocationConstraint,
} from '../../location/utils/location-constraint.util';
import type {
	FlexiblePlacement,
	PlacementRequest,
	WholeMachineShape,
} from '../../machine/types/machine-scheduling.types';
import { MachineTier } from '../../marketplace/enums/machine-tier.enum';
import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import type { Workload } from '../../workload/entities/workload.entity';

export interface ResolvedPlacement {
	request: PlacementRequest;
	expectedPriceCardId?: string;
	wholeMachine?: WholeMachineShape;
}

type PlacementColumns = Pick<
	Workload,
	| 'placementKind'
	| 'pinnedMachineId'
	| 'placementCategory'
	| 'placementLocations'
	| 'placementWholeMachine'
	| 'placementInterruptible'
	| 'placementAllowsContainerIsolation'
	| 'originLatitude'
	| 'originLongitude'
	| 'placementMinimumTier'
	| 'placementMinimumGpuMemoryGib'
	| 'maxHourlyPriceMicroUsd'
>;

export function applyPlacement(
	workload: PlacementColumns,
	placement: Pick<ResolvedPlacement, 'request'>
): void {
	const { request } = placement;
	workload.placementKind = request.kind;
	workload.placementWholeMachine = request.wholeMachine;
	workload.maxHourlyPriceMicroUsd =
		request.maxHourlyPriceMicroUsd?.toString() ?? null;
	workload.placementMinimumGpuMemoryGib = request.minimumGpuMemoryGiB ?? null;
	workload.placementInterruptible = request.interruptible ?? false;
	workload.placementAllowsContainerIsolation =
		request.allowContainerIsolation ?? false;
	if (request.kind === PlacementKind.PINNED) {
		workload.pinnedMachineId = request.machineId;
		workload.placementCategory = null;
		workload.placementLocations = [];
		workload.originLatitude = null;
		workload.originLongitude = null;
		workload.placementMinimumTier = null;
		return;
	}
	workload.pinnedMachineId = null;
	workload.placementCategory = request.category ?? null;
	workload.placementLocations = request.locations.map(locationConstraintCode);
	workload.originLatitude = request.origin?.latitude ?? null;
	workload.originLongitude = request.origin?.longitude ?? null;
	workload.placementMinimumTier = request.minimumTier ?? null;
}

export function isInterruptiblePlacement(placement: PlacementRequest): boolean {
	return placement.interruptible === true;
}

export function placementRequest(workload: PlacementColumns): PlacementRequest {
	const rental = {
		wholeMachine: workload.placementWholeMachine,
		maxHourlyPriceMicroUsd:
			MicroUsd.parseNullable(workload.maxHourlyPriceMicroUsd) ?? undefined,
		minimumGpuMemoryGiB: workload.placementMinimumGpuMemoryGib ?? undefined,
		interruptible: workload.placementInterruptible,
		allowContainerIsolation: workload.placementAllowsContainerIsolation,
	};
	if (
		workload.placementKind === PlacementKind.PINNED &&
		workload.pinnedMachineId
	) {
		return {
			kind: PlacementKind.PINNED,
			machineId: workload.pinnedMachineId,
			...rental,
		};
	}
	return {
		...rental,
		kind: PlacementKind.FLEXIBLE,
		locations: workload.placementLocations.map(parseLocationConstraint),
		origin: geoPoint({
			latitude: workload.originLatitude,
			longitude: workload.originLongitude,
		}),
		category: workload.placementCategory ?? undefined,
		minimumTier: workload.placementMinimumTier ?? undefined,
	};
}

export function platformWorkloadPlacement(
	origin: GeoPoint | null = null
): FlexiblePlacement {
	return {
		kind: PlacementKind.FLEXIBLE,
		locations: [],
		wholeMachine: false,
		origin,
		minimumTier: MachineTier.COMMUNITY,
	};
}

export function trustedPlatformPlacement(): FlexiblePlacement {
	return { ...platformWorkloadPlacement(), trustedMachinesOnly: true };
}
