/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import { VOLUME_SIZE_LIMITS } from '@snapflow/schemas/volume/constants/volume.constants';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { Deployment } from '../../../deployment/entities/deployment.entity';
import { Environment } from '../../../environment/entities/environment.entity';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import type { WorkloadRequirements } from '../../../machine/types/machine-scheduling.types';
import { isolatesWithContainers } from '../../../machine/utils/machine-tenancy.util';
import { MachineListing } from '../../../marketplace/entities/machine-listing.entity';
import { machineOpenTo } from '../../../marketplace/utils/listings/listing-offer.util';
import { REMOVED_VOLUME_STATES } from '../../../volume/constants/volume.constants';
import { Volume } from '../../../volume/entities/volume.entity';
import { VolumeState } from '../../../volume/enums/volume-state.enum';
import { VolumeNotFoundException } from '../../../volume/exceptions/volume-not-found.exception';
import { VolumeProvisioningService } from '../../../volume/services/volume-provisioning.service';
import { backupTrailsMachine } from '../../../volume/utils/backup-age.util';
import { mountingWorkload } from '../../../volume/utils/volume-mount.util';
import { machineLost } from '../../../workload/managers/actions/workload.action';
import type { WorkloadPodSource } from '../../../workload/utils/runtime/workload-runtime-spec.util';
import { SERVICE_DATA_VOLUME_NAME_SUFFIX } from '../../constants/service.constants';
import { Service } from '../../entities/service.entity';
import { DataMoveSource } from '../../enums/data-move-source.enum';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import { dataWaitsForMachine } from '../../utils/rollout/data-recovery.util';
import { mountsDataVolume } from '../../utils/rollout/service-release.util';
import type { ServicePlacement } from '../relocation/service-placement.service';

const CHOSEN_TRIGGERS: readonly DeploymentTrigger[] = [
	DeploymentTrigger.MANUAL,
	DeploymentTrigger.API,
];

const UNKNOWN_GROWTH_FAILURE = 'The machine gave no reason';

export interface EnsuredDataVolume {
	volume: Volume | null;
	created: boolean;
}

export interface DataMove {
	volume: Volume;
	source: DataMoveSource;
}

export function movedVolume({
	volume: { id, backupArtifactId },
	source,
}: DataMove): Pick<
	WorkloadRequirements,
	'movedVolumeIds' | 'restoredBackupIds'
> {
	return source === DataMoveSource.LIVE
		? { movedVolumeIds: [id] }
		: { restoredBackupIds: backupArtifactId ? [backupArtifactId] : [] };
}

function dataVolumeName({ appName }: Service): string {
	return `${appName}${SERVICE_DATA_VOLUME_NAME_SUFFIX}`;
}

function neverPlaced({ homeMachineId, attachmentGeneration }: Volume): boolean {
	return !homeMachineId && attachmentGeneration === 0;
}

async function assignOwner(
	manager: EntityManager,
	{ id, environmentId }: Service,
	volume: Volume
): Promise<void> {
	const { projectId } = await manager.findOneOrFail(Environment, {
		id: environmentId,
	});
	volume.projectId = projectId;
	volume.environmentId = environmentId;
	volume.serviceId = id;
	await manager.flush();
}

@Injectable()
export class ServiceDataVolumeService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly provisioning: VolumeProvisioningService,
		private readonly config: TypedConfigService
	) {}

	async ensure(
		service: Service,
		pod: WorkloadPodSource
	): Promise<EnsuredDataVolume> {
		if (!mountsDataVolume(pod)) return { volume: null, created: false };
		return this.entityManager.fork().transactional(async (manager) => {
			const locked = await manager.findOneOrFail(
				Service,
				{ id: service.id },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (locked.dataVolumeId) {
				service.dataVolumeId = locked.dataVolumeId;
				const volume = await manager.findOneOrFail(Volume, {
					id: locked.dataVolumeId,
				});
				return { volume, created: neverPlaced(volume) };
			}
			const volume = await this.provision(
				manager,
				locked,
				VOLUME_SIZE_LIMITS.DEFAULT_GIB
			);
			service.dataVolumeId = volume.id;
			return { volume, created: true };
		});
	}

	async provision(
		manager: EntityManager,
		service: Service,
		sizeGiB: number
	): Promise<Volume> {
		const volume = await this.provisioning.create(
			service.organizationId,
			{ name: dataVolumeName(service), sizeGiB, backupEnabled: true },
			manager
		);
		service.dataVolumeId = volume.id;
		await assignOwner(manager, service, volume);
		return volume;
	}

	async replaceEmpty(
		manager: EntityManager,
		service: Service,
		{ sizeGiB }: Pick<Volume, 'sizeGiB'>
	): Promise<void> {
		if (sizeGiB === VOLUME_SIZE_LIMITS.DEFAULT_GIB) return;
		await this.provision(manager, service, sizeGiB);
	}

	async planMove(
		volume: Volume | null,
		{ machineId, request }: Pick<ServicePlacement, 'machineId' | 'request'>,
		displaced: boolean
	): Promise<DataMove | null> {
		if (!volume) return null;
		if (volume.state === VolumeState.RELEASED) {
			return { volume, source: DataMoveSource.RELEASED };
		}
		if (volume.state === VolumeState.RESTORE_FAILED) {
			return { volume, source: DataMoveSource.UNFINISHED };
		}
		if (!volume.homeMachineId) return null;
		if (volume.homeMachineId === machineId) return null;
		const home = await this.entityManager
			.fork()
			.findOne(Machine, { id: volume.homeMachineId });
		if (machineLost(home)) {
			return { volume, source: DataMoveSource.LOST };
		}
		const listing = await this.entityManager
			.fork()
			.findOne(MachineListing, { machineId: volume.homeMachineId });
		const leavesHome =
			home?.draining ||
			displaced ||
			(home &&
				(!machineOpenTo(home, listing, volume.organizationId) ||
					(isolatesWithContainers(home) && !request.allowContainerIsolation)));
		return machineId || leavesHome
			? { volume, source: DataMoveSource.LIVE }
			: null;
	}

	current({ dataVolumeId }: Service): Promise<Volume | null> {
		if (!dataVolumeId) return Promise.resolve(null);
		return this.entityManager.fork().findOne(Volume, { id: dataVolumeId });
	}

	async sizeGiB(
		manager: EntityManager,
		{ dataVolumeId }: Service
	): Promise<number> {
		const volume =
			dataVolumeId && (await manager.findOne(Volume, { id: dataVolumeId }));
		return volume ? volume.sizeGiB : VOLUME_SIZE_LIMITS.DEFAULT_GIB;
	}

	async assertGrown(volumeId: string, requestedGiB: number): Promise<void> {
		const { sizeGiB, targetSizeGiB, errorReason } = await this.entityManager
			.fork()
			.findOneOrFail(Volume, { id: volumeId });
		if (!targetSizeGiB && sizeGiB < requestedGiB) {
			throw SERVICE_ERRORS.dataNotGrown(
				requestedGiB,
				errorReason ?? UNKNOWN_GROWTH_FAILURE
			);
		}
	}

	async assertRecoverable(
		{ volume, source }: DataMove,
		deploymentId: string | null
	): Promise<void> {
		if (source !== DataMoveSource.LOST) return;
		if (!volume.backupArtifactId) throw dataWaitsForMachine(volume);
		const manager = this.entityManager.fork();
		const deployment = deploymentId
			? await manager.findOneOrFail(
					Deployment,
					{ id: deploymentId },
					{ fields: ['trigger'] }
				)
			: null;
		if (deployment?.trigger && CHOSEN_TRIGGERS.includes(deployment.trigger)) {
			return;
		}
		const home =
			volume.homeMachineId &&
			(await manager.findOneOrFail(Machine, { id: volume.homeMachineId }));
		if (
			home &&
			home.state !== MachineState.REVOKED &&
			backupTrailsMachine(
				volume.lastBackupAt ?? null,
				home,
				this.config.getOrThrow('volumeBackup.intervalSeconds')
			)
		) {
			throw dataWaitsForMachine(volume);
		}
	}

	async detach(
		manager: EntityManager,
		service: Service
	): Promise<Volume | null> {
		const { dataVolumeId } = service;
		if (!dataVolumeId) return null;
		const volume = await manager.findOneOrFail(Volume, { id: dataVolumeId });
		volume.name = `${volume.name}-${volume.id}`;
		if (volume.state === VolumeState.READY) volume.targetSizeGiB = null;
		service.dataVolumeId = null;
		await manager.flush();
		return volume;
	}

	async discard(service: Service): Promise<void> {
		const { id, dataVolumeId } = service;
		if (!dataVolumeId) return;
		await this.entityManager.fork().transactional(async (manager) => {
			const locked = await manager.findOneOrFail(
				Service,
				{ id, dataVolumeId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			const discarded = await this.detach(manager, locked);
			await this.remove(manager, dataVolumeId);
			if (discarded) await this.replaceEmpty(manager, locked, discarded);
			service.dataVolumeId = locked.dataVolumeId;
		});
	}

	async attachable(
		manager: EntityManager,
		organizationId: string,
		volumeId: string,
		lockMode?: LockMode
	): Promise<Volume> {
		const volume = await manager.findOne(
			Volume,
			{ id: volumeId, organizationId, state: { $ne: VolumeState.DELETED } },
			{ lockMode }
		);
		if (!volume) throw new VolumeNotFoundException(volumeId);
		const usedByService = await manager.count(Service, {
			dataVolumeId: volumeId,
		});
		if (
			volume.state !== VolumeState.READY ||
			volume.activeAttachmentId ||
			usedByService > 0 ||
			(await mountingWorkload(manager, volume))
		) {
			throw SERVICE_ERRORS.dataVolumeInUse();
		}
		return volume;
	}

	async attach(
		manager: EntityManager,
		service: Service,
		volume: Volume
	): Promise<void> {
		volume.name = dataVolumeName(service);
		service.dataVolumeId = volume.id;
		await assignOwner(manager, service, volume);
	}

	async followService(manager: EntityManager, service: Service): Promise<void> {
		if (!service.dataVolumeId) return;
		const volume = await manager.findOneOrFail(Volume, {
			id: service.dataVolumeId,
		});
		await assignOwner(manager, service, volume);
	}

	async remove(manager: EntityManager, volumeId: string): Promise<void> {
		const remaining = await manager.count(Volume, {
			id: volumeId,
			state: { $nin: [...REMOVED_VOLUME_STATES] },
		});
		if (remaining > 0) await this.provisioning.delete(volumeId);
	}
}
