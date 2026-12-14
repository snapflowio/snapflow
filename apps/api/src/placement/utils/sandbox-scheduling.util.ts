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
import { machineWorkloadFingerprint } from '../../machine/utils/machine-workload-fingerprint.util';
import type { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { placementRequest } from './sandbox-placement.util';

type SchedulableSandbox = Pick<
	Sandbox,
	| 'organizationId'
	| 'snapshot'
	| 'sourceImage'
	| 'mode'
	| 'capabilities'
	| 'cpu'
	| 'mem'
	| 'disk'
	| 'gpu'
	| 'gpuType'
	| 'volumes'
	| 'workload'
	| 'placementKind'
	| 'pinnedMachineId'
	| 'placementCategory'
	| 'placementLocations'
	| 'placementOwnMachinesOnly'
	| 'placementWholeMachine'
	| 'placementInterruptible'
	| 'originLatitude'
	| 'originLongitude'
	| 'placementMinimumTier'
	| 'placementMinimumGpuMemoryGib'
	| 'maxHourlyPriceMicroUsd'
>;

export function sandboxSchedulingParameters(
	sandbox: SchedulableSandbox
): CustomerMachineParams {
	return {
		customerOrganizationId: sandbox.organizationId,
		placement: placementRequest(sandbox),
		...ResourceShape.fromSandbox(sandbox),
		gpuType: sandbox.gpuType ?? null,
		mode: sandbox.mode,
		capabilities: sandbox.capabilities,
		volumeIds: sandbox.volumes.map(({ volumeId }) => volumeId),
		workloadLifecycle: Boolean(sandbox.workload),
		workloadFingerprint: machineWorkloadFingerprint({
			snapshot: sandbox.snapshot ?? sandbox.sourceImage ?? null,
			mode: sandbox.mode,
			capabilities: sandbox.capabilities,
			...ResourceShape.fromSandbox(sandbox),
		}),
	};
}
