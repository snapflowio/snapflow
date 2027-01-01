/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ResourceShape } from '../../common/values/resource-shape.value';
import type { CustomerMachineParams } from '../../machine/types/machine-scheduling.types';
import { workloadFingerprint } from '../../machine/utils/machine-workload-fingerprint.util';
import type { Workload } from '../../workload/entities/workload.entity';
import { placementRequest } from './workload-placement.util';

export type SchedulableWorkload = Pick<
	Workload,
	| 'id'
	| 'ownerKind'
	| 'ownerId'
	| 'organizationId'
	| 'snapshot'
	| 'sourceImage'
	| 'mode'
	| 'capabilities'
	| 'cpu'
	| 'cpuClass'
	| 'mem'
	| 'disk'
	| 'gpu'
	| 'gpuType'
	| 'volumes'
	| 'processSettings'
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

export function workloadSchedulingParameters(
	workload: SchedulableWorkload
): CustomerMachineParams {
	return {
		customerOrganizationId: workload.organizationId,
		workloadId: workload.id,
		ownerKind: workload.ownerKind,
		ownerId: workload.ownerId,
		placement: placementRequest(workload),
		...ResourceShape.fromSandbox(workload),
		cpuClass: workload.cpuClass,
		gpuType: workload.gpuType ?? null,
		mode: workload.mode,
		capabilities: workload.capabilities,
		volumeIds: workload.volumes.map(({ volumeId }) => volumeId),
		workloadLifecycle: Boolean(workload.processSettings),
		workloadFingerprint: workloadFingerprint(workload),
	};
}
