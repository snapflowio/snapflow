/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';
import { JobService } from '../../machine-job/services/job.service';
import { RegistryImageCleanupService } from '../../registry/services/registry-image-cleanup.service';
import { SnapshotManagerRegistryService } from '../../registry/services/snapshot-manager-registry.service';
import { BUILD_ABANDONED_REASON } from '../constants/build.constants';
import { Build } from '../entities/build.entity';
import { BuildStatus } from '../enums/build-status.enum';
import {
	abandonedBuilds,
	unusedBuilds,
} from '../queries/build-maintenance.query';
import { BuildReservationService } from '../services/build-reservation.service';
import { builtImageReference } from '../utils/build-repository.util';

@Injectable()
export class BuildMaintenanceManager {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobs: JobService,
		private readonly reservations: BuildReservationService,
		private readonly registryImages: RegistryImageCleanupService,
		private readonly platformRegistry: SnapshotManagerRegistryService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async settleAbandoned(): Promise<void> {
		await this.maintain(abandonedBuilds(this.entityManager), (build) =>
			this.abandon(build)
		);
	}

	@CreateRequestContext()
	async pruneUnused(): Promise<void> {
		await this.maintain(unusedBuilds(this.entityManager), (build) =>
			this.remove(build)
		);
	}

	private async maintain(
		builds: AsyncIterable<{ id: string }>,
		settle: (build: Build) => Promise<void>
	): Promise<void> {
		const failures: Error[] = [];
		for await (const { id } of builds) {
			try {
				const build = await this.entityManager.fork().findOne(Build, { id });
				if (build) await settle(build);
			} catch (error) {
				failures.push(
					new Error(`Could not maintain build ${id}: ${errorMessage(error)}`, {
						cause: error,
					})
				);
			}
		}
		if (failures.length > 0) {
			throw new AggregateError(
				failures,
				`Build maintenance failed for ${failures.length} builds`
			);
		}
	}

	private async abandon(build: Build): Promise<void> {
		await this.reservations.release(build.workloadId);
		await this.entityManager.fork().transactional(async (manager) => {
			await this.jobs.cancel(
				manager,
				build.machineJobId,
				BUILD_ABANDONED_REASON
			);
			await manager.nativeUpdate(
				Build,
				{ id: build.id, status: BuildStatus.RUNNING },
				{
					status: BuildStatus.CANCELLED,
					errorMessage: BUILD_ABANDONED_REASON,
					finishedAt: new Date(),
				}
			);
		});
	}

	private remove({ id }: Build): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const build = await manager.findOne(
				Build,
				{ id },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!build) return;
			if (build.digest && !(await this.builtAgain(manager, build))) {
				await this.registryImages.deleteImageFromRegistry(
					builtImageReference(build),
					this.platformRegistry.internal()
				);
			}
			await manager.nativeDelete(Build, { id });
		});
	}

	private async builtAgain(
		manager: EntityManager,
		{ id, repository, digest }: Build
	): Promise<boolean> {
		const builds = await manager.count(Build, {
			id: { $ne: id },
			repository,
			digest,
		});
		return builds > 0;
	}
}
