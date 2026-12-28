/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { RollbackState } from '@snapflow/schemas/deployment/enums/rollback-state.enum';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { MachineJobDispatchService } from '../../machine-job/services/machine-job-dispatch.service';
import { MachineRegistryCredentialService } from '../../registry/services/access/machine-registry-credential.service';
import { SnapshotManagerRegistryService } from '../../registry/services/snapshot-manager-registry.service';
import { parseRelease } from '../../service/utils/rollout/service-release.util';
import { serviceOwner } from '../../service/utils/service-owner.util';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import {
	DEPLOYMENT_MAINTENANCE_BATCH_SIZE,
	ROLLBACK_COPY,
	ROLLBACK_LOG,
} from '../constants/deployment.constants';
import { Rollback } from '../entities/rollback.entity';
import { DeploymentLogService } from './deployment-log.service';
import { RollbackConfigCipher } from './rollback-config-cipher.service';
import {
	type RollbackImageCopy,
	RollbackImageService,
	type StoredImage,
} from './rollback-image.service';

type CopyOutcome = StoredImage | { failure: string } | null;

const COPY_FAILED_REASON = 'the copy job failed';

@Injectable()
export class RollbackCopyService {
	private readonly logger = new Logger(RollbackCopyService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly images: RollbackImageService,
		private readonly cipher: RollbackConfigCipher,
		private readonly dispatch: MachineJobDispatchService,
		private readonly platformRegistry: SnapshotManagerRegistryService,
		private readonly registryCredentials: MachineRegistryCredentialService,
		private readonly logs: DeploymentLogService
	) {}

	async copyPending(): Promise<void> {
		const manager = this.entityManager.fork();
		const rollbacks = await manager.find(
			Rollback,
			{ state: RollbackState.COPYING, removedAt: null },
			{
				fields: ['id', 'organizationId'],
				orderBy: [
					{ copyCheckedAt: QueryOrder.ASC_NULLS_FIRST },
					{ createdAt: QueryOrder.ASC },
				],
				limit: DEPLOYMENT_MAINTENANCE_BATCH_SIZE,
			}
		);
		if (rollbacks.length === 0) return;
		await manager.nativeUpdate(
			Rollback,
			{ id: { $in: rollbacks.map(({ id }) => id) } },
			{ copyCheckedAt: await databaseNow(manager) }
		);
		for (const { id, organizationId } of rollbacks) {
			try {
				await this.images.exclusively(organizationId, async () => {
					const rollback = await this.entityManager.fork().findOne(Rollback, {
						id,
						state: RollbackState.COPYING,
						removedAt: null,
					});
					if (rollback) await this.advance(rollback);
				});
			} catch (error) {
				this.logger.error(
					`Could not copy the images of rollback ${id}: ${errorMessage(error)}`
				);
			}
		}
	}

	private async advance(rollback: Rollback): Promise<void> {
		const stored = new Map<string, StoredImage>();
		const failures: string[] = [];
		let waiting = false;
		for (const copy of this.images.pendingCopies(rollback)) {
			const outcome = await this.copy(rollback, copy);
			if (outcome === null) waiting = true;
			else if ('failure' in outcome) {
				failures.push(ROLLBACK_LOG.notCopied(copy.source, outcome.failure));
			} else stored.set(copy.source, outcome);
		}
		if (waiting) {
			if (stored.size > 0) {
				await this.record(rollback, stored, RollbackState.COPYING);
			}
			return;
		}
		const failed = failures.length > 0;
		await this.record(
			rollback,
			stored,
			failed ? RollbackState.FAILED : RollbackState.READY
		);
		if (!rollback.deploymentId) return;
		await this.logs.append(
			{ id: rollback.deploymentId, organizationId: rollback.organizationId },
			failed ? failures : [ROLLBACK_LOG.copied(rollback.version)]
		);
	}

	private async record(
		rollback: Rollback,
		stored: ReadonlyMap<string, StoredImage>,
		state: RollbackState
	): Promise<void> {
		const images = Object.fromEntries(
			Object.entries(rollback.images).map(([container, ref]) => [
				container,
				stored.get(ref)?.ref ?? ref,
			])
		);
		const copiedSizes = new Map(
			[...stored.values()].map(({ ref, sizeGiB }) => [ref, sizeGiB])
		);
		const imageSizesGiB = Object.fromEntries(
			Object.values(images).map((ref) => [
				ref,
				copiedSizes.get(ref) ?? rollback.imageSizesGiB[ref] ?? 0,
			])
		);
		scopedAbortSignal()?.throwIfAborted();
		await this.entityManager
			.fork()
			.nativeUpdate(
				Rollback,
				{ id: rollback.id, removedAt: null },
				{ images, imageSizesGiB, state }
			);
	}

	private async copy(
		rollback: Rollback,
		copy: RollbackImageCopy
	): Promise<CopyOutcome> {
		const manager = this.entityManager.fork();
		const jobs = await this.images.copyJobs(manager, copy);
		const stored = await this.images.storedCopy(copy, jobs);
		if (stored) return stored;
		const [latest] = jobs;
		if (latest) {
			if (!latest.completedAt) return null;
			if (jobs.length >= ROLLBACK_COPY.MAXIMUM_ATTEMPTS) {
				return { failure: latest.errorMessage ?? COPY_FAILED_REASON };
			}
			const retryAt =
				latest.completedAt.getTime() +
				ROLLBACK_COPY.RETRY_MINUTES * MILLISECONDS_PER_MINUTE;
			if (Date.now() < retryAt) return null;
		}
		await this.start(manager, rollback, copy);
		return null;
	}

	private async start(
		manager: EntityManager,
		rollback: Rollback,
		{ source, destination }: RollbackImageCopy
	): Promise<void> {
		if (!rollback.serviceId) return;
		const running = await manager.findOne(
			Workload,
			{
				...serviceOwner(rollback.serviceId),
				state: WorkloadState.STARTED,
				desiredState: { $ne: WorkloadDesiredState.DESTROYED },
				machineId: { $ne: null },
			},
			{ orderBy: { createdAt: 'desc' } }
		);
		if (!running?.machineId) return;
		const registryId = parseRelease(this.cipher.open(rollback))?.registries[
			source
		];
		const registry = registryId
			? await RequestContext.create(this.entityManager, () =>
					this.registryCredentials.find(registryId)
				)
			: null;
		await this.dispatch.publishSnapshot(
			{ id: running.machineId },
			source,
			registry ?? undefined,
			destination,
			this.platformRegistry.internal()
		);
	}
}
