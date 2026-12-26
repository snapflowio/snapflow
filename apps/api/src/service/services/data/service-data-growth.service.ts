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
import { ConflictException, Injectable } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { apiError } from '../../../common/utils/error/api-error.util';
import type { Deployment } from '../../../deployment/entities/deployment.entity';
import type { DeploymentOrigin } from '../../../deployment/services/deployment-queue.service';
import { Volume } from '../../../volume/entities/volume.entity';
import { VolumeErrorCode } from '../../../volume/enums/volume-error-code.enum';
import { VolumeResizeService } from '../../../volume/services/volume-resize.service';
import type { Service } from '../../entities/service.entity';
import { ServiceActionService } from '../actions/service-action.service';
import { ServiceRolloutService } from '../rollout/service-rollout.service';
import { ServiceService } from '../service.service';
import { ServiceDataVolumeService } from './service-data-volume.service';
import { ServiceVolumeService } from './service-volume.service';

const GROWTH_DEPLOYMENT_TITLE = 'Data volume growth';

@Injectable()
export class ServiceDataGrowthService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly serviceVolumes: ServiceVolumeService,
		private readonly dataVolumes: ServiceDataVolumeService,
		private readonly resizes: VolumeResizeService,
		private readonly actions: ServiceActionService,
		private readonly rollout: ServiceRolloutService
	) {}

	async grow(
		organizationId: string,
		serviceId: string,
		sizeGiB: number,
		origin: DeploymentOrigin
	): Promise<Deployment | null> {
		const service = await this.services.findOne(organizationId, serviceId);
		return this.rollout.whileIdle(service, () =>
			this.requestGrowth(service, sizeGiB, origin)
		);
	}

	private requestGrowth(
		{ id, organizationId }: Service,
		sizeGiB: number,
		origin: DeploymentOrigin
	): Promise<Deployment | null> {
		return this.entityManager.fork().transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				id,
				LockMode.PESSIMISTIC_WRITE
			);
			if (!service.dataVolumeId) {
				await this.provision(manager, service, sizeGiB);
				return null;
			}
			const volume = await manager.findOneOrFail(
				Volume,
				{ id: service.dataVolumeId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			const needsRestart = await this.resizes.resizeOnRelease(
				manager,
				volume,
				sizeGiB
			);
			if (!needsRestart) return null;
			return this.actions.enqueueFor(
				manager,
				service,
				DeploymentKind.RELOCATE,
				{
					title: GROWTH_DEPLOYMENT_TITLE,
					description: `Grows the data volume from ${volume.sizeGiB} GiB to ${sizeGiB} GiB`,
				},
				origin
			);
		});
	}

	private async provision(
		manager: EntityManager,
		service: Service,
		sizeGiB: number
	): Promise<void> {
		const mounted = await this.serviceVolumes.list(manager, service);
		if (mounted.length === 0) {
			throw new ConflictException(
				apiError(
					VolumeErrorCode.NOT_MOUNTED,
					'This service keeps no data in a volume. Add a volume mount first, then set its size.'
				)
			);
		}
		await this.dataVolumes.provision(manager, service, sizeGiB);
	}
}
