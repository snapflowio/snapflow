/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { Deployment } from '../../deployment/entities/deployment.entity';
import type { SnapshotInfoResult } from '../../machine/dto/contract/snapshot-info-result.dto';
import type { Job } from '../../machine-job/entities/job.entity';
import type { Registry } from '../../registry/entities/registry.entity';
import { SnapshotManagerRegistryService } from '../../registry/services/snapshot-manager-registry.service';
import { registryRepositoryPrefix } from '../../registry/utils/registry-prefix.util';
import { Service } from '../../service/entities/service.entity';
import { FILES_IMAGE_NAME } from '../../service/utils/rollout/service-release.util';
import type { Workload } from '../../workload/entities/workload.entity';
import { BUILD_DIGEST_ALGORITHM } from '../constants/build.constants';
import { Build } from '../entities/build.entity';
import { BuildKind } from '../enums/build-kind.enum';
import { BuildStatus } from '../enums/build-status.enum';
import { buildRepositoryPath } from '../utils/build-repository.util';

type ServiceScope = Pick<Service, 'id' | 'organizationId'>;

@Injectable()
export class FilesImageService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly platformRegistry: SnapshotManagerRegistryService
	) {}

	target({ organizationId, id }: ServiceScope): {
		image: string;
		registry: Registry;
	} {
		return {
			image: `${buildRepositoryPath(organizationId, id)}:${randomUUID()}`,
			registry: this.platformRegistry.internal(),
		};
	}

	reference(service: ServiceScope, hash: string): string {
		return `${this.repository(service)}@${BUILD_DIGEST_ALGORITHM}:${hash}`;
	}

	async record(
		job: Job,
		{
			organizationId,
			ownerId,
			deploymentId,
		}: Pick<Workload, 'organizationId' | 'ownerId' | 'deploymentId'>,
		{ hash, sizeGB }: SnapshotInfoResult
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			if ((await manager.count(Build, { machineJobId: job.id })) > 0) return;
			const [service, deployment] = await Promise.all([
				manager.findOne(Service, { id: ownerId }),
				deploymentId ? manager.findOne(Deployment, { id: deploymentId }) : null,
			]);
			const finishedAt = job.completedAt ?? new Date();
			manager.create(Build, {
				organizationId,
				serviceId: service?.id ?? null,
				deploymentId: deployment?.id ?? null,
				containerName: FILES_IMAGE_NAME,
				kind: BuildKind.FILES,
				status: BuildStatus.COMPLETED,
				repository: this.repository({ organizationId, id: ownerId }),
				digest: `${BUILD_DIGEST_ALGORITHM}:${hash}`,
				sizeGiB: sizeGB,
				workloadId: job.resourceId,
				machineJobId: job.id,
				machineId: job.machineId,
				startedAt: job.startedAt ?? finishedAt,
				finishedAt,
			});
		});
	}

	private repository({ organizationId, id }: ServiceScope): string {
		return `${registryRepositoryPrefix(this.platformRegistry.internal())}/${buildRepositoryPath(organizationId, id)}`;
	}
}
