/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { RollbackState } from '@snapflow/schemas/deployment/enums/rollback-state.enum';
import { OrganizationStorageCapService } from '../../organization/services/organization-storage-cap.service';
import { ROLLBACK_DEPLOYMENT_TITLE } from '../constants/deployment.constants';
import type { Deployment } from '../entities/deployment.entity';
import { Rollback } from '../entities/rollback.entity';
import { DEPLOYMENT_ERRORS } from '../exceptions/deployment.exception';
import {
	nextRollbackVersion,
	runningVersionId,
} from '../queries/rollback.query';
import { rollbackDeploymentDescription } from '../utils/deployment-log.util';
import {
	type DeploymentOrigin,
	DeploymentQueueService,
} from './deployment-queue.service';
import { DeploymentStepRegistry } from './deployment-step-registry.service';
import { RollbackConfigCipher } from './rollback-config-cipher.service';
import { RollbackImageService } from './rollback-image.service';
import { RollbackRemovalService } from './rollback-removal.service';

export interface RollbackRecord {
	deployment: Pick<Deployment, 'id' | 'organizationId'>;
	serviceId: string;
	images: Record<string, string>;
	config: string;
}

export interface RollbackRestorePoint
	extends Pick<Rollback, 'version' | 'images'> {
	config: string;
	registries: Record<string, string>;
}

export interface ServiceRollbacks {
	rollbacks: Rollback[];
	liveVersionId: string | null;
}

@Injectable()
export class RollbackService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly queue: DeploymentQueueService,
		private readonly cipher: RollbackConfigCipher,
		private readonly images: RollbackImageService,
		private readonly removal: RollbackRemovalService,
		private readonly registry: DeploymentStepRegistry,
		private readonly storageCap: OrganizationStorageCapService
	) {}

	async listByService(
		organizationId: string,
		serviceId: string
	): Promise<ServiceRollbacks> {
		const [rollbacks, liveVersionId] = await Promise.all([
			this.entityManager.find(
				Rollback,
				{ organizationId, serviceId, removedAt: null },
				{ orderBy: { version: QueryOrder.DESC } }
			),
			runningVersionId(this.entityManager, serviceId),
		]);
		return { rollbacks, liveVersionId };
	}

	rollback(
		organizationId: string,
		rollbackId: string,
		origin: DeploymentOrigin
	): Promise<Deployment> {
		return this.entityManager.transactional(async (manager) => {
			const rollback = await manager.findOne(
				Rollback,
				{ id: rollbackId, organizationId, removedAt: null },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!rollback?.serviceId) throw DEPLOYMENT_ERRORS.rollbackNotFound();
			const { serviceId } = rollback;
			const handler = await this.registry.resolve(manager, {
				ownerKind: DeploymentOwnerKind.SERVICE,
				serviceId,
			});
			handler.assertRestorable(this.config(rollback));
			return this.queue.enqueue(manager, {
				organizationId,
				kind: DeploymentKind.ROLLBACK,
				owner: { kind: DeploymentOwnerKind.SERVICE, id: serviceId },
				queueGroup: serviceId,
				title: ROLLBACK_DEPLOYMENT_TITLE,
				description: rollbackDeploymentDescription(rollback.version),
				rollbackId: rollback.id,
				origin,
			});
		});
	}

	remove(organizationId: string, rollbackId: string): Promise<void> {
		return this.removal.remove(this.entityManager, {
			id: rollbackId,
			organizationId,
		});
	}

	async isRecorded(deploymentId: string): Promise<boolean> {
		const recorded = await this.entityManager
			.fork()
			.count(Rollback, { deploymentId });
		return recorded > 0;
	}

	async record({
		deployment,
		serviceId,
		images,
		config,
	}: RollbackRecord): Promise<Rollback> {
		const { organizationId } = deployment;
		await this.storageCap.assertAvailable(organizationId);
		const imageSizesGiB = await this.images.imageSizes(
			this.entityManager.fork(),
			{ organizationId, images }
		);
		return this.entityManager.fork().transactional(async (manager) => {
			const id = randomUUID();
			const copies = this.images.pendingCopies({ id, organizationId, images });
			const rollback = manager.create(Rollback, {
				id,
				organizationId,
				serviceId,
				version: await nextRollbackVersion(manager, serviceId),
				deploymentId: deployment.id,
				versionId: deployment.id,
				state: copies.length > 0 ? RollbackState.COPYING : RollbackState.READY,
				images,
				imageSizesGiB,
			});
			this.cipher.seal(rollback, config);
			await manager.flush();
			return rollback;
		});
	}

	async restorePoint(
		deployment: Pick<Deployment, 'organizationId' | 'rollbackId'>
	): Promise<RollbackRestorePoint> {
		if (!deployment.rollbackId) throw DEPLOYMENT_ERRORS.rollbackNotFound();
		const rollback = await this.entityManager.fork().findOne(Rollback, {
			id: deployment.rollbackId,
			organizationId: deployment.organizationId,
		});
		if (!rollback) throw DEPLOYMENT_ERRORS.rollbackNotFound();
		return {
			version: rollback.version,
			images: rollback.images,
			registries: this.images.storedRegistries(rollback.images),
			config: this.config(rollback),
		};
	}

	private config(rollback: Rollback): string {
		if (!rollback.encryptedConfig) {
			throw DEPLOYMENT_ERRORS.rollbackContextNotFound();
		}
		return this.cipher.open(rollback);
	}
}
