/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GpuType } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import type { MicroUsd } from '../../common/values/micro-usd.value';
import type { ResourceShapeFields } from '../../common/values/resource-shape.value';
import type {
	GeoPoint,
	LocationConstraint,
} from '../../location/types/geo-location.types';
import type { MachineCategory } from '../../marketplace/enums/machine-category.enum';
import type { MachineTier } from '../../marketplace/enums/machine-tier.enum';
import type { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import type { PlacementPolicy } from '../../project/dto/fields/placement-policy.field';
import type { GuestCapability } from '../../workload/enums/guest-capability.enum';
import type { WorkloadMode } from '../../workload/enums/workload-mode.enum';
import type { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import type { CpuClass } from '../enums/cpu-class.enum';

interface PlacementTerms {
	wholeMachine: boolean;
	maxHourlyPriceMicroUsd?: MicroUsd;
	minimumGpuMemoryGiB?: number;
	interruptible?: boolean;
	allowContainerIsolation?: boolean;
}

export interface PinnedPlacement extends PlacementTerms {
	kind: PlacementKind.PINNED;
	machineId: string;
}

export interface FlexiblePlacement extends PlacementTerms {
	kind: PlacementKind.FLEXIBLE;
	locations: LocationConstraint[];
	origin: GeoPoint | null;
	category?: MachineCategory;
	minimumTier?: MachineTier;
	trustedMachinesOnly?: boolean;
}

export type PlacementRequest = PinnedPlacement | FlexiblePlacement;

export interface MachineComputeShape {
	cpu: number;
	memoryGiB: number;
	gpu: number;
}

export interface WholeMachineShape extends MachineComputeShape {
	gpuType: GpuType | null;
}

export interface WorkloadRequirements {
	mode?: WorkloadMode;
	capabilities?: GuestCapability[];
	requiresVolumes?: boolean;
	volumeIds?: readonly string[];
	movedVolumeIds?: readonly string[];
	restoredBackupIds?: readonly string[];
	newVolumeGiB?: number;
	ownerKind?: WorkloadOwnerKind;
	ownerId?: string;
	workloadLifecycle?: boolean;
}

export interface MachineDemand {
	shape: ResourceShapeFields;
	cpuClass: CpuClass;
	replicas: number;
}

interface HostGateParams {
	excludedMachineIds?: string[];
	workloadFingerprint?: string;
}

export interface GetMachineParams extends WorkloadRequirements, HostGateParams {
	customerOrganizationId: string | null;
	placement: PlacementRequest;
	placementPolicy?: PlacementPolicy | null;
	snapshotRef?: string;
	snapshotRequired?: boolean;
	gpu: number;
	cpuClass: CpuClass;
	cpu?: number;
	memoryGiB?: number;
	diskGiB?: number;
	transientDiskGiB?: number;
	gpuType: GpuType | GpuType[] | null;
	resident?: boolean;
	replicas?: number;
	companions?: readonly MachineDemand[];
	releasedWorkloadIds?: readonly string[];
	workloadId?: string;
}

export interface CustomerMachineParams extends GetMachineParams {
	customerOrganizationId: string;
}
