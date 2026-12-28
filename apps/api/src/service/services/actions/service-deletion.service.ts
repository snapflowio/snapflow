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
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { DEPLOYMENT_SERVICE_DELETED_REASON } from '../../../deployment/constants/deployment.constants';
import { DeploymentRunService } from '../../../deployment/services/deployment-run.service';
import { publishWebhook } from '../../../webhook/utils/webhook-publish.util';
import { DEPLOYMENT_READINESS_TIMEOUT_SECONDS } from '../../constants/service.constants';
import { ServiceEvents } from '../../constants/service-events.constants';
import type { Service } from '../../entities/service.entity';
import { ServiceDeletingEvent } from '../../events/service-deleting.event';
import { serviceDeletedWebhook } from '../../utils/service-webhook.util';
import { ServiceDataVolumeService } from '../data/service-data-volume.service';
import { ServiceWorkloadService } from '../runtime/service-workload.service';
import { ServiceWorkloadLifecycleService } from '../runtime/service-workload-lifecycle.service';
import { ServiceService } from '../service.service';

export interface ServiceDeletionOptions {
	deleteVolumes: boolean;
	deleteBackupFiles: boolean;
}

@Injectable()
export class ServiceDeletionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly workloads: ServiceWorkloadService,
		private readonly lifecycle: ServiceWorkloadLifecycleService,
		private readonly dataVolumes: ServiceDataVolumeService,
		private readonly runs: DeploymentRunService,
		private readonly eventEmitter: EventEmitter2
	) {}

	async remove(
		organizationId: string,
		serviceId: string,
		{ deleteVolumes, deleteBackupFiles }: ServiceDeletionOptions
	): Promise<void> {
		const service = await this.services.findOne(organizationId, serviceId);
		const dataVolumeId = deleteVolumes ? service.dataVolumeId : null;
		await this.destroyLive(service.id);
		await this.entityManager.transactional(async (manager) => {
			await this.runs.discard(
				manager,
				[{ kind: DeploymentOwnerKind.SERVICE, id: service.id }],
				DEPLOYMENT_SERVICE_DELETED_REASON
			);
			const locked = await this.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			await this.eventEmitter.emitAsync(
				ServiceEvents.DELETING,
				new ServiceDeletingEvent(
					manager,
					locked,
					deleteVolumes,
					deleteBackupFiles
				)
			);
			await manager.remove(locked).flush();
			if (dataVolumeId) await this.dataVolumes.remove(manager, dataVolumeId);
			await publishWebhook(manager, serviceDeletedWebhook(locked));
		});
		await this.destroyLive(service.id);
	}

	async removeData(service: Service, signal: AbortSignal): Promise<void> {
		if (!service.dataVolumeId) return;
		await this.lifecycle.destroyAndWait(
			await this.workloads.live(service.id),
			service.dataVolumeId,
			DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
			signal
		);
		await this.dataVolumes.discard(service);
	}

	private async destroyLive(serviceId: string): Promise<void> {
		await this.lifecycle.destroy(await this.workloads.live(serviceId));
	}
}
