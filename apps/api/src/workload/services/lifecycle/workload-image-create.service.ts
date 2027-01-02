/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { Attributes } from '@opentelemetry/api';
import type { GpuType } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import type { CreateBuildInfoDto } from '../../../build/dto/create-build-info.dto';
import { BUILD_ERRORS } from '../../../build/exceptions/build.exception';
import { registerBuildInfo } from '../../../build/utils/build-info.util';
import { withBuilderRoom } from '../../../build/utils/builder-room.util';
import { EgressPolicyService } from '../../../egress/services/egress-policy.service';
import { observeOperation } from '../../../infra/logging/utils/operation-observability.util';
import type {
	CustomerMachineParams,
	WorkloadRequirements,
} from '../../../machine/types/machine-scheduling.types';
import { OrganizationService } from '../../../organization/services/organization.service';
import { OrganizationLimitsService } from '../../../organization/services/organization-limits.service';
import { OrganizationQuotaService } from '../../../organization/services/organization-quota.service';
import { workloadQuotaUsage } from '../../../organization/utils/organization-usage.util';
import { NoAvailableMachineError } from '../../../placement/exceptions/no-available-machine.exception';
import { environmentPlacementPolicy } from '../../../placement/queries/project-placement-policy.query';
import { MachineSchedulingService } from '../../../placement/services/machine-scheduling.service';
import { WorkloadPlacementResolverService } from '../../../placement/services/workload-placement-resolver.service';
import { resolveGpuTypePreferences } from '../../../placement/utils/gpu-type-preferences.util';
import { lockOrganizationAdmission } from '../../../placement/utils/organization-admission.util';
import { workloadSchedulingParameters } from '../../../placement/utils/workload-scheduling.util';
import {
	SandboxSnapshotLookupService,
	type WorkloadImageSource,
} from '../../../snapshot/services/sandbox-snapshot-lookup.service';
import { snapshotWorkloadShape } from '../../../snapshot/utils/snapshot-shape.util';
import { unplacedVolumeGiB } from '../../../volume/queries/unplaced-volume-size.query';
import type { PlacementRequestDto } from '../../dto/placement.dto';
import type { WorkloadVolumeDto } from '../../dto/workload-volume.dto';
import type { Workload } from '../../entities/workload.entity';
import { WorkloadState } from '../../enums/workload-state.enum';
import {
	type ReservedInsert,
	WorkloadRepository,
} from '../../repositories/workload.repository';
import { isEphemeral } from '../../utils/runtime/ephemeral.util';
import {
	applyBuildSource,
	applyImageSource,
	rentedSnapshotShape,
	withGpuType,
} from '../../utils/runtime/workload-create-shape.util';
import type { WorkloadRuntimeIntent } from '../../utils/runtime/workload-runtime-intent.util';
import {
	WorkloadAdmissionService,
	type WorkloadDefinition,
} from '../admission/workload-admission.service';
import {
	MachineReservationService,
	type VersionReplacement,
} from '../reservation/machine-reservation.service';
import { WorkloadQuotaService } from '../runtime/workload-quota.service';
import { WorkloadRuntimeSpecService } from '../runtime/workload-runtime-spec.service';
import { WorkloadCreateNotifier } from './workload-create-notifier.service';
import { WorkloadStartWaitService } from './workload-start-wait.service';

interface WorkloadBuildSource {
	info: CreateBuildInfoDto;
	gpuTypes?: GpuType[];
}

export interface WorkloadImageCreateRequest {
	definition: WorkloadDefinition;
	snapshot?: string;
	image?: WorkloadImageSource;
	build?: WorkloadBuildSource;
	runtimeIntent?: (
		workload: Workload,
		machineId: string
	) => Promise<WorkloadRuntimeIntent>;
	waitForPlacement?: boolean;
	capacityOnly?: boolean;
	prepare?: (workload: Workload) => void;
	resources: Parameters<typeof snapshotWorkloadShape>[0];
	gpuType?: GpuType | null;
	placement?: PlacementRequestDto;
	environmentId?: string;
	callerAddress?: string;
	volumes?: WorkloadVolumeDto[];
	persistRelated?: (
		manager: EntityManager,
		workload: Workload
	) => Promise<void>;
	manager: EntityManager;
	attributes: Attributes;
}

export interface WorkloadReplacement
	extends Pick<
			WorkloadImageCreateRequest,
			| 'definition'
			| 'resources'
			| 'gpuType'
			| 'placement'
			| 'volumes'
			| 'manager'
		>,
		Pick<WorkloadRequirements, 'movedVolumeIds' | 'restoredBackupIds'>,
		VersionReplacement {
	image: WorkloadImageSource;
	newVolumeGiB: number;
	excludedMachineIds: string[];
}

function reservedState({
	build,
	capacityOnly,
}: WorkloadImageCreateRequest): WorkloadState {
	if (capacityOnly) return WorkloadState.STARTED;
	return build ? WorkloadState.UNKNOWN : WorkloadState.CREATING;
}

@Injectable()
export class WorkloadImageCreateService {
	constructor(
		private readonly admission: WorkloadAdmissionService,
		private readonly placements: WorkloadPlacementResolverService,
		private readonly snapshotLookup: SandboxSnapshotLookupService,
		private readonly workloadRepository: WorkloadRepository,
		private readonly machineReservations: MachineReservationService,
		private readonly quota: WorkloadQuotaService,
		private readonly quotas: OrganizationQuotaService,
		private readonly organizationLimitsService: OrganizationLimitsService,
		private readonly organizations: OrganizationService,
		private readonly createNotifier: WorkloadCreateNotifier,
		private readonly runtimeSpecs: WorkloadRuntimeSpecService,
		private readonly machineScheduling: MachineSchedulingService,
		private readonly startWaits: WorkloadStartWaitService,
		private readonly egressPolicy: EgressPolicyService
	) {}

	async create(request: WorkloadImageCreateRequest): Promise<Workload> {
		const { definition, manager, attributes } = request;
		const { organizationId } = definition;
		await this.organizations.assertActive(organizationId);
		const organizationLimits =
			await this.organizationLimitsService.get(organizationId);
		const placement = await observeOperation(
			'workload.admission.placement',
			attributes,
			() =>
				this.placements.resolvePlacement(
					organizationId,
					request.placement,
					request.callerAddress
				)
		);
		const buildInfo =
			request.build &&
			(await registerBuildInfo(manager, organizationId, request.build.info));
		const source = buildInfo
			? { ref: buildInfo.snapshotRef, snapshot: null }
			: (request.image ??
				(await observeOperation('workload.admission.snapshot', attributes, () =>
					this.snapshotLookup.resolve(organizationId, request.snapshot)
				)));
		const shape = rentedSnapshotShape(
			withGpuType(
				snapshotWorkloadShape(request.resources, source.snapshot),
				request.gpuType
			),
			placement
		);
		const quota = await this.quotas.find(organizationId);
		const gpuTypePreferences = resolveGpuTypePreferences(
			shape.gpu,
			shape.gpuType ? [shape.gpuType] : request.build?.gpuTypes,
			quota.allowedGpuTypes
		);
		await observeOperation(
			'workload.admission.quota_reservation',
			{ ...attributes, 'workload.gpu_requested': shape.gpu > 0 },
			() =>
				request.capacityOnly
					? lockOrganizationAdmission(
							manager,
							this.organizations,
							organizationId
						)
					: this.quota.validateOrganizationQuotas(manager, {
							organizationLimits,
							usage: workloadQuotaUsage(shape),
							ephemeral: isEphemeral(definition),
							quota,
						})
		);
		const volumes = await observeOperation(
			'workload.admission.volume_resolution',
			{
				...attributes,
				'workload.has_volumes': (request.volumes?.length ?? 0) > 0,
			},
			() => this.admission.resolveVolumes(organizationId, request.volumes)
		);
		const workload = this.admission.newWorkload(definition, {
			organizationLimits,
			placement,
			shape,
			volumes,
		});
		if (buildInfo) applyBuildSource(workload, buildInfo, gpuTypePreferences);
		else applyImageSource(workload, source, shape);
		workload.egressTierBandwidthBps = await this.egressPolicy.bandwidthBps(
			manager,
			organizationId
		);
		request.prepare?.(workload);
		await this.admission.assertStartPayable(workload);
		const schedulingParameters: CustomerMachineParams = {
			...workloadSchedulingParameters(workload),
			transientDiskGiB: await unplacedVolumeGiB(
				manager,
				workload.volumes.map(({ volumeId }) => volumeId)
			),
			snapshotRef: source.ref,
			snapshotRequired: buildInfo !== undefined,
			gpuType: gpuTypePreferences ?? null,
			...(request.environmentId && {
				placementPolicy: await environmentPlacementPolicy(
					manager,
					request.environmentId
				),
			}),
		};
		workload.pending = !request.capacityOnly;
		workload.state = reservedState(request);
		const related = request.persistRelated;
		const persistRelated = related
			? (persistManager: EntityManager) => related(persistManager, workload)
			: undefined;
		const inserted = await observeOperation(
			'workload.scheduling.reservation',
			attributes,
			() =>
				this.insert(workload, {
					manager,
					persistRelated,
					schedulingParameters,
					expectedPriceCardId: placement.expectedPriceCardId,
					waitForPlacement: request.waitForPlacement ?? true,
					runtimeIntent: this.runtimeIntent(request, workload),
				})
		);
		if (request.capacityOnly) return inserted;
		this.createNotifier.notifyCreated(inserted, attributes);
		return inserted;
	}

	private runtimeIntent(
		{ build, capacityOnly, runtimeIntent }: WorkloadImageCreateRequest,
		workload: Workload
	): ReservedInsert['runtimeIntent'] {
		if (capacityOnly || build) return undefined;
		return (machineId) =>
			runtimeIntent
				? runtimeIntent(workload, machineId)
				: this.runtimeSpecs.imageIntent(workload, machineId);
	}

	async assertReplaceable({
		definition,
		image,
		resources,
		gpuType,
		volumes,
		newVolumeGiB,
		excludedMachineIds,
		movedVolumeIds,
		restoredBackupIds,
		manager,
		replicas,
		replacedWorkloadIds,
		placement: requestedPlacement,
	}: WorkloadReplacement): Promise<string> {
		const { organizationId } = definition;
		await this.organizations.assertActive(organizationId);
		const organizationLimits =
			await this.organizationLimitsService.get(organizationId);
		const placement = await this.placements.resolvePlacement(
			organizationId,
			requestedPlacement,
			undefined
		);
		const shape = withGpuType(snapshotWorkloadShape(resources, null), gpuType);
		const quota = await this.quotas.find(organizationId);
		const gpuTypePreferences = resolveGpuTypePreferences(
			shape.gpu,
			shape.gpuType ? [shape.gpuType] : undefined,
			quota.allowedGpuTypes
		);
		await this.quota.validateOrganizationQuotas(manager, {
			organizationLimits,
			usage: workloadQuotaUsage(shape),
			replicas,
			ephemeral: isEphemeral(definition),
			quota,
			excludeWorkloadIds: replacedWorkloadIds,
		});
		const workload = this.admission.newWorkload(definition, {
			organizationLimits,
			placement,
			shape,
			volumes,
		});
		applyImageSource(workload, image, shape);
		await this.admission.assertStartPayable(workload);
		return this.machineReservations.assertReplaceable(
			manager,
			{
				...workloadSchedulingParameters(workload),
				newVolumeGiB,
				excludedMachineIds,
				movedVolumeIds,
				restoredBackupIds,
				transientDiskGiB:
					newVolumeGiB +
					(await unplacedVolumeGiB(
						manager,
						workload.volumes.map(({ volumeId }) => volumeId)
					)),
				gpuType: gpuTypePreferences ?? null,
			},
			{ replicas, replacedWorkloadIds }
		);
	}

	private async insert(
		workload: Workload,
		options: {
			manager: EntityManager;
			persistRelated?: (manager: EntityManager) => Promise<void>;
			schedulingParameters: CustomerMachineParams;
			expectedPriceCardId?: string;
			waitForPlacement: boolean;
			runtimeIntent: ReservedInsert['runtimeIntent'];
		}
	): Promise<Workload> {
		const { manager, persistRelated, schedulingParameters } = options;
		const { gpuType } = workload;
		try {
			return await this.workloadRepository.insertWithMachineReservation(
				workload,
				{
					reserveMachine: async (reservationManager) => {
						const reserved = await this.machineReservations.reserve(
							reservationManager,
							schedulingParameters,
							[],
							options.expectedPriceCardId
						);
						if (workload.buildInfo && workload.gpu > 0) {
							workload.gpuType = reserved.machine.gpuType;
						}
						return reserved;
					},
					persistRelated,
					manager,
					runtimeIntent: options.runtimeIntent,
				}
			);
		} catch (error) {
			if (
				!(error instanceof NoAvailableMachineError) ||
				!options.waitForPlacement ||
				!(await this.machineScheduling.placementCanEverBeMet(
					schedulingParameters
				))
			) {
				throw error;
			}
			if (
				workload.buildInfo &&
				!(await this.machineScheduling.machineCouldFit(
					withBuilderRoom(schedulingParameters)
				))
			) {
				throw BUILD_ERRORS.noMachineForImage();
			}
			workload.machineId = null;
			workload.gpuType = gpuType;
			workload.state = workload.buildInfo
				? WorkloadState.PENDING_BUILD
				: WorkloadState.PENDING_PLACEMENT;
			workload.startWaitUntil = await this.startWaits.deadline();
			return this.workloadRepository.insert(workload, persistRelated, manager);
		}
	}
}
