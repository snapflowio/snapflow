/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { Deployment } from '../../../deployment/entities/deployment.entity';
import { pinned } from '../../../environment/utils/environment-placement.util';
import { placementFailure } from '../../../environment/utils/placement-failure.util';
import { PlacementKind } from '../../../marketplace/enums/placement-kind.enum';
import { WorkloadSecretEnvCipher } from '../../../secrets/services/workload-secret-env-cipher.service';
import type { WorkloadImageSource } from '../../../snapshot/services/sandbox-snapshot-lookup.service';
import type { Volume } from '../../../volume/entities/volume.entity';
import { machinesKeepingCopies } from '../../../volume/queries/kept-volume-copy.query';
import { assertNoKeptCopy } from '../../../volume/utils/volume-home.util';
import { grownSizeGiB } from '../../../volume/utils/volume-size.util';
import { SERVICE_DATA_VOLUME_PATH } from '../../../workload/constants/workload-pod.constants';
import type { PlacementRequestDto } from '../../../workload/dto/placement.dto';
import type { WorkloadVolumeDto } from '../../../workload/dto/workload-volume.dto';
import type { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadMode } from '../../../workload/enums/workload-mode.enum';
import {
	type WorkloadImageCreateRequest,
	WorkloadImageCreateService,
} from '../../../workload/services/lifecycle/workload-image-create.service';
import { WorkloadRuntimeSpecService } from '../../../workload/services/runtime/workload-runtime-spec.service';
import type { ImageRegistries } from '../../../workload/types/image-registries.types';
import type { WorkloadPodSource } from '../../../workload/utils/runtime/workload-runtime-spec.util';
import { SERVICE_ROLLOUT_ATTRIBUTES } from '../../constants/service.constants';
import { Service } from '../../entities/service.entity';
import { ServiceNotFoundException } from '../../exceptions/service-not-found.exception';
import type { RestorableVersion } from '../../schemas/restorable-version.schema';
import type { ServiceRelease } from '../../schemas/service-release.schema';
import { podCapabilities } from '../../utils/rollout/service-release.util';
import {
	type ServiceWorkloadOwner,
	serviceOwner,
} from '../../utils/service-owner.util';
import { rentedPlacement } from '../../utils/service-rental.util';
import {
	type DataMove,
	movedVolume,
} from '../data/service-data-volume.service';
import {
	type ReplicaPlacement,
	ServicePlacementService,
} from '../relocation/service-placement.service';

interface ServiceReplicaRequest {
	owner: ServiceWorkloadOwner;
	pod: WorkloadPodSource;
	env: Readonly<Record<string, string>>;
	resources: ServiceRelease['resources'];
	registries: ImageRegistries;
	placement: PlacementRequestDto;
	dataVolume: Pick<Volume, 'id'> | null;
	deploymentId: string | null;
	apiKeyId: string | null;
	replicaIndex: number;
}

interface ReplacementVolume {
	newVolumeGiB?: number;
	dataMove?: DataMove | null;
}

export type ServiceReplicaPlan = Omit<
	ServiceReplicaRequest,
	'replicaIndex' | 'placement' | 'apiKeyId'
> & { placement: ReplicaPlacement };

function workloadRequest(
	{ organizationId }: Service,
	{
		owner,
		pod,
		resources: { cpu, cpuClass, memoryGiB, diskGiB, gpu, gpuType },
	}: Pick<ServiceReplicaRequest, 'owner' | 'pod' | 'resources'>
): Pick<WorkloadImageCreateRequest, 'definition' | 'resources' | 'gpuType'> {
	return {
		definition: {
			...owner,
			organizationId,
			mode: WorkloadMode.STANDARD,
			cpuClass,
			capabilities: podCapabilities(pod),
		},
		resources: { cpu, memory: memoryGiB, disk: diskGiB, gpu },
		gpuType,
	};
}

function replicaImage(pod: WorkloadPodSource): WorkloadImageSource {
	return { snapshot: null, ref: pod.spec.containers[0].image };
}

function replicaVolumes(
	dataVolume: ServiceReplicaRequest['dataVolume']
): WorkloadVolumeDto[] {
	return dataVolume
		? [{ volumeId: dataVolume.id, mountPath: SERVICE_DATA_VOLUME_PATH }]
		: [];
}

@Injectable()
export class ServiceReplicaService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly creates: WorkloadImageCreateService,
		private readonly runtimeSpecs: WorkloadRuntimeSpecService,
		private readonly envCipher: WorkloadSecretEnvCipher,
		private readonly placements: ServicePlacementService
	) {}

	async assertReplaceable(
		service: Service,
		replicas: number,
		plan: ServiceReplicaPlan,
		previous: readonly Workload[],
		{
			dataMove,
			newVolumeGiB = dataMove ? grownSizeGiB(dataMove.volume) : 0,
		}: ReplacementVolume = {}
	): Promise<string> {
		const { pod, placement, dataVolume } = plan;
		try {
			return await this.entityManager.fork().transactional(async (manager) => {
				const { request } = placement;
				if (dataMove && request.machineId) {
					await assertNoKeptCopy(
						manager,
						dataMove.volume.id,
						request.machineId
					);
				}
				return this.creates.assertReplaceable({
					...workloadRequest(service, plan),
					image: replicaImage(pod),
					volumes: replicaVolumes(dataVolume),
					newVolumeGiB,
					excludedMachineIds: dataMove
						? await machinesKeepingCopies(manager, [dataMove.volume.id])
						: [],
					...(dataMove && movedVolume(dataMove)),
					placement: rentedPlacement(request, plan.resources),
					manager,
					replicas,
					replacedWorkloadIds: previous.map(({ id }) => id),
				});
			});
		} catch (error) {
			throw placementFailure(error, placement);
		}
	}

	async restore(
		service: Service,
		{
			pod,
			env,
			resources,
			registries,
			replicas,
			machineId,
			allowsContainerIsolation,
			dataVolumeId,
			deploymentId,
		}: RestorableVersion,
		assertHeld: (manager: EntityManager) => Promise<void>
	): Promise<Workload[]> {
		const manager = this.entityManager.fork();
		if ((await manager.count(Service, { id: service.id })) === 0) {
			throw new ServiceNotFoundException();
		}
		return this.create(
			service,
			replicas,
			{
				owner: serviceOwner(service.id),
				pod,
				env,
				resources,
				registries,
				placement: {
					request: pinned(machineId, {
						interruptible: resources.interruptible,
						allowContainerIsolation: allowsContainerIsolation,
					}),
				},
				dataVolume: dataVolumeId ? { id: dataVolumeId } : null,
				deploymentId,
			},
			assertHeld
		);
	}

	async create(
		service: Service,
		replicas: number,
		{ placement, ...plan }: ServiceReplicaPlan,
		assertHeld: (manager: EntityManager) => Promise<void>
	): Promise<Workload[]> {
		return this.entityManager.fork().transactional(async (manager) => {
			let machineId = await this.placements.lockMachine(manager, service);
			await assertHeld(manager);
			const deployment =
				plan.deploymentId &&
				(await manager.findOne(
					Deployment,
					{ id: plan.deploymentId },
					{ fields: ['apiKeyId'] }
				));
			const created: Workload[] = [];
			for (let replicaIndex = 0; replicaIndex < replicas; replicaIndex += 1) {
				const workload = await this.createReplica(manager, service, {
					...plan,
					placement:
						machineId && placement.request.kind !== PlacementKind.PINNED
							? pinned(machineId, placement.request)
							: placement.request,
					apiKeyId: deployment ? deployment.apiKeyId : null,
					replicaIndex,
				});
				machineId ??= workload.machineId ?? null;
				created.push(workload);
			}
			return created;
		});
	}

	private createReplica(
		manager: EntityManager,
		service: Service,
		request: ServiceReplicaRequest
	): Promise<Workload> {
		return this.creates.create({
			...workloadRequest(service, request),
			image: replicaImage(request.pod),
			placement: rentedPlacement(request.placement, request.resources),
			waitForPlacement: false,
			prepare: (workload) => {
				workload.deploymentId = request.deploymentId;
				workload.apiKeyId = request.apiKeyId;
				workload.replicaIndex = request.replicaIndex;
				workload.encryptedSecretEnv = this.envCipher.seal(
					workload,
					request.env
				);
				workload.volumes = replicaVolumes(request.dataVolume);
			},
			runtimeIntent: (workload, machineId) =>
				this.runtimeSpecs.podIntent(
					workload,
					machineId,
					request.pod,
					request.registries
				),
			manager,
			attributes: SERVICE_ROLLOUT_ATTRIBUTES,
		});
	}
}
