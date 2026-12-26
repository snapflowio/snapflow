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
import {
	canonicalJson,
	jsonValue,
} from '../../common/utils/canonical-json.util';
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import { DeterministicHmacService } from '../../infra/encryption/services/deterministic-hmac.service';
import { RegistryImageError } from '../../registry/exceptions/registry-image.exception';
import { RegistryImageService } from '../../registry/services/registry-image.service';
import { SnapshotManagerRegistryService } from '../../registry/services/snapshot-manager-registry.service';
import {
	BUILD_INPUTS_DIGEST_DOMAIN,
	BUILD_LOG,
} from '../constants/build.constants';
import { Build } from '../entities/build.entity';
import { BuildStatus } from '../enums/build-status.enum';
import type { ServiceBuildRequest } from '../types/service-build.types';
import { builtImageReference } from '../utils/build-repository.util';
import { mustBuild } from '../utils/build-reuse.util';
import { sourceIdentity } from '../utils/build-source.util';

@Injectable()
export class BuildReuseService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly images: RegistryImageService,
		private readonly platformRegistry: SnapshotManagerRegistryService,
		private readonly hmac: DeterministicHmacService
	) {}

	inputsDigest(
		containerName: string,
		{
			previewDeploymentId,
			cacheScope,
			source,
			patches,
			definition,
		}: ServiceBuildRequest
	): string {
		return this.hmac.derive(
			BUILD_INPUTS_DIGEST_DOMAIN,
			canonicalJson(
				jsonValue({
					containerName,
					previewDeploymentId,
					cacheScope,
					source: sourceIdentity(source),
					patches,
					definition: { ...definition, cleanCache: false },
				})
			)
		);
	}

	async reuse(
		context: DeploymentStepContext,
		containerName: string,
		request: ServiceBuildRequest,
		inputsDigest: string
	): Promise<Build | null> {
		if (mustBuild(context.deployment, request)) return null;
		const earlier = await this.entityManager.fork().findOne(
			Build,
			{
				organizationId: request.service.organizationId,
				serviceId: request.service.id,
				previewDeploymentId: request.previewDeploymentId,
				containerName,
				inputsDigest,
				status: BuildStatus.COMPLETED,
			},
			{ orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC } }
		);
		if (!earlier || !(await this.readable(context, earlier))) return null;
		const reused = await this.claim(context, earlier);
		if (!reused) return null;
		await context.record({ buildId: reused.id });
		await context.log([BUILD_LOG.reused(builtImageReference(reused))]);
		return reused;
	}

	private async readable(
		context: DeploymentStepContext,
		build: Build
	): Promise<boolean> {
		const image = builtImageReference(build);
		try {
			await this.images.configuration(image, this.platformRegistry.internal());
			return true;
		} catch (error) {
			if (!(error instanceof RegistryImageError)) throw error;
			await context.log([BUILD_LOG.reuseUnavailable(image, error.message)]);
			return false;
		}
	}

	private claim(
		context: DeploymentStepContext,
		{ id }: Build
	): Promise<Build | null> {
		return this.entityManager.fork().transactional(async (manager) => {
			const earlier = await manager.findOne(
				Build,
				{ id, status: BuildStatus.COMPLETED },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!earlier) return null;
			const now = new Date();
			return manager.create(Build, {
				id: randomUUID(),
				organizationId: earlier.organizationId,
				serviceId: earlier.serviceId,
				previewDeploymentId: earlier.previewDeploymentId,
				deploymentId: context.deployment.id,
				containerName: earlier.containerName,
				kind: earlier.kind,
				status: BuildStatus.COMPLETED,
				sourceUrl: earlier.sourceUrl,
				sourceRevision: earlier.sourceRevision,
				repository: earlier.repository,
				digest: earlier.digest,
				sizeGiB: earlier.sizeGiB,
				inputsDigest: earlier.inputsDigest,
				workloadId: earlier.workloadId,
				machineJobId: earlier.machineJobId,
				machineId: earlier.machineId,
				startedAt: now,
				finishedAt: now,
			});
		});
	}
}
