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
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import type { DeploymentOrigin } from '../../deployment/services/deployment-queue.service';
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import { DEPLOYMENT_READINESS_TIMEOUT_SECONDS } from '../../service/constants/service.constants';
import type { Service } from '../../service/entities/service.entity';
import { ServiceActionService } from '../../service/services/actions/service-action.service';
import { ServiceDataVolumeService } from '../../service/services/data/service-data-volume.service';
import { ServicePlacementService } from '../../service/services/relocation/service-placement.service';
import { ServiceRolloutService } from '../../service/services/rollout/service-rollout.service';
import { ServiceReplicaService } from '../../service/services/runtime/service-replica.service';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import { ServiceWorkloadLifecycleService } from '../../service/services/runtime/service-workload-lifecycle.service';
import { serviceOwner } from '../../service/utils/service-owner.util';
import type { Volume } from '../../volume/entities/volume.entity';
import { volumeDatabaseData } from '../../volume/queries/volume-database-data.query';
import type { VolumeDatabaseData } from '../../volume/schemas/volume-database-data.schema';
import type { VolumeFilter } from '../../volume/utils/volume-scope.util';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import {
	DATABASE_DATA_VOLUME_DEPLOYMENT,
	DATABASE_LOG,
	DATABASE_REBUILD_DEPLOYMENT,
} from '../constants/database.constants';
import type {
	ChangeDatabaseVolumeDto,
	RebuildDatabaseDto,
} from '../dto/database.dto';
import { DATABASE_ERRORS } from '../exceptions/database-rule.exception';
import { usableDataVolumes } from '../queries/usable-data-volume.query';
import { type DatabaseRecord, DatabaseService } from './database.service';
import { DatabaseCredentialService } from './database-credential.service';

interface DataReplacement {
	volumeId: string | null;
	deleteReplaced: boolean;
	origin: DeploymentOrigin;
}

@Injectable()
export class DatabaseDataService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly databases: DatabaseService,
		private readonly credentials: DatabaseCredentialService,
		private readonly workloads: ServiceWorkloadService,
		private readonly replicas: ServiceReplicaService,
		private readonly lifecycle: ServiceWorkloadLifecycleService,
		private readonly placements: ServicePlacementService,
		private readonly dataVolumes: ServiceDataVolumeService,
		private readonly rollout: ServiceRolloutService,
		private readonly actions: ServiceActionService
	) {}

	find({ service }: DatabaseRecord): Promise<VolumeDatabaseData | null> {
		return volumeDatabaseData(this.entityManager.fork(), service.dataVolumeId);
	}

	async rebuild(
		organizationId: string,
		databaseId: string,
		{ appName, deleteVolume }: RebuildDatabaseDto,
		origin: DeploymentOrigin
	): Promise<Deployment> {
		const { service } = await this.databases.findOne(
			organizationId,
			databaseId
		);
		if (appName !== service.appName) {
			throw DATABASE_ERRORS.rebuildNotConfirmed(service.appName);
		}
		return this.rollout.whileIdle(service, (signal) =>
			this.replace(
				service,
				{ volumeId: null, deleteReplaced: deleteVolume, origin },
				signal
			)
		);
	}

	async listUsable(
		organizationId: string,
		databaseId: string,
		visible: VolumeFilter
	): Promise<Volume[]> {
		const { database } = await this.databases.findOne(
			organizationId,
			databaseId
		);
		return usableDataVolumes(this.entityManager.fork(), {
			organizationId,
			engine: database.engine,
			visible,
		});
	}

	async changeVolume(
		organizationId: string,
		databaseId: string,
		{ volumeId }: ChangeDatabaseVolumeDto,
		origin: DeploymentOrigin
	): Promise<Deployment> {
		const { service } = await this.databases.findOne(
			organizationId,
			databaseId
		);
		return this.rollout.whileIdle(service, (signal) =>
			this.replace(service, { volumeId, deleteReplaced: false, origin }, signal)
		);
	}

	async awaitReplaced(
		{ service }: DatabaseRecord,
		{ log, signal }: DeploymentStepContext
	): Promise<void> {
		const stopping = await this.entityManager.fork().find(Workload, {
			...serviceOwner(service.id),
			desiredState: WorkloadDesiredState.DESTROYED,
			state: { $ne: WorkloadState.DESTROYED },
		});
		if (stopping.length === 0) return;
		await log([DATABASE_LOG.awaitingReplaced]);
		await this.lifecycle.destroyAndWait(
			stopping,
			null,
			DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
			signal
		);
	}

	async discardUnfinished(
		record: DatabaseRecord,
		{ log, signal }: DeploymentStepContext
	): Promise<void> {
		const { service } = record;
		const { id, dataVolumeId } = service;
		if (
			!dataVolumeId ||
			(await this.find(record)) ||
			!(await this.rollout.firstStartFailed(service)) ||
			(await this.workloads.live(id)).length > 0
		) {
			return;
		}
		await log([DATABASE_LOG.unfinishedFirstStart]);
		await this.lifecycle.releaseAll(
			id,
			dataVolumeId,
			DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
			signal
		);
		await this.dataVolumes.discard(service);
	}

	private async replace(
		{ id, organizationId }: Service,
		replacement: DataReplacement,
		signal: AbortSignal
	): Promise<Deployment> {
		const manager = this.entityManager.fork();
		const record = await this.databases.require(manager, organizationId, id);
		const { volumeId, origin } = replacement;
		await this.entityManager
			.fork()
			.transactional((checking) =>
				this.actions.assertDeployable(checking, record.service, origin)
			);
		const next = volumeId ? await this.usable(manager, record, volumeId) : null;
		const previous = await this.workloads.live(id);
		await this.assertFits(record.service, previous, next);
		await this.lifecycle.destroy(previous, signal);
		return this.startWith(record.service, replacement);
	}

	private async usable(
		manager: EntityManager,
		{ service, database }: DatabaseRecord,
		volumeId: string,
		lockMode?: LockMode
	): Promise<Volume> {
		const volume = await this.dataVolumes.attachable(
			manager,
			service.organizationId,
			volumeId,
			lockMode
		);
		if (volume.databaseData?.engine !== database.engine) {
			throw DATABASE_ERRORS.dataVolumeMismatch(database.engine);
		}
		return volume;
	}

	private async assertFits(
		service: Service,
		previous: readonly Workload[],
		next: Volume | null
	): Promise<void> {
		const current = await this.workloads.restorable(previous);
		if (!current) return;
		await this.replicas.assertReplaceable(
			service,
			current.replicas,
			{
				...current,
				owner: serviceOwner(service.id),
				placement: await this.placements.resolve(service),
				dataVolume: next,
			},
			previous,
			{
				newVolumeGiB: next
					? 0
					: await this.dataVolumes.sizeGiB(this.entityManager.fork(), service),
			}
		);
	}

	private startWith(
		{ id, organizationId }: Service,
		{ volumeId, deleteReplaced, origin }: DataReplacement
	): Promise<Deployment> {
		return this.entityManager.fork().transactional(async (manager) => {
			const record = await this.databases.require(
				manager,
				organizationId,
				id,
				LockMode.PESSIMISTIC_WRITE
			);
			const { service } = record;
			const next = volumeId
				? await this.usable(
						manager,
						record,
						volumeId,
						LockMode.PESSIMISTIC_WRITE
					)
				: null;
			const replaced = await this.dataVolumes.detach(manager, service);
			if (deleteReplaced && replaced) {
				await this.dataVolumes.remove(manager, replaced.id);
			}
			if (next) {
				await this.dataVolumes.attach(manager, service, next);
			} else if (replaced) {
				await this.dataVolumes.replaceEmpty(manager, service, replaced);
			}
			this.credentials.discardPending(record);
			return this.actions.enqueueFor(
				manager,
				service,
				DeploymentKind.DEPLOY,
				next ? DATABASE_DATA_VOLUME_DEPLOYMENT : DATABASE_REBUILD_DEPLOYMENT,
				origin
			);
		});
	}
}
