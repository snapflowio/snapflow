/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type EntityClass,
	type FilterQuery,
	LockMode,
	type OrderDefinition,
	QueryOrder,
} from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import type { NotFoundException } from '@nestjs/common';
import { BACKUP_LIMITS } from '@snapflow/schemas/backup/constants/backup.constants';
import type { CursorPageQuery } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import type { DeploymentService } from '../../deployment/services/deployment.service';
import type { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import type { DeploymentOwner } from '../../deployment/types/deployment-owner.types';
import { Destination } from '../../destination/entities/destination.entity';
import { DESTINATION_ERRORS } from '../../destination/exceptions/destination.exception';
import { Service } from '../../service/entities/service.entity';
import { serviceSummaries } from '../../service/queries/service-summary.query';
import type { ServiceService } from '../../service/services/service.service';
import {
	BACKUP_REASON,
	BACKUP_RUNS_LIST_LIMIT,
} from '../constants/backup.constants';
import type { RecurringBackup } from '../entities/recurring-backup.entity';
import { BACKUP_ERRORS } from '../exceptions/backup.exception';
import { type BackupRuns, latestRuns } from '../queries/latest-run.query';
import type {
	BackupListEntry,
	RecurringBackupInput,
} from '../types/recurring-backup.types';
import {
	planRecurringBackup,
	updateRecurringBackup,
} from '../utils/recurring-backup.util';
import type { BackupPurgeService } from './backup-purge.service';
import type { RecurringBackupRunService } from './recurring-backup-run.service';

const OLDEST_FIRST: OrderDefinition<RecurringBackup> = {
	createdAt: QueryOrder.ASC,
	id: QueryOrder.ASC,
};

const NEWEST_FIRST: OrderDefinition<RecurringBackup> = {
	createdAt: QueryOrder.DESC,
	id: QueryOrder.DESC,
};

export interface RecurringBackupContext {
	entityManager: EntityManager;
	services: ServiceService;
	deployments: DeploymentService;
	runs: DeploymentRunService;
	purges: BackupPurgeService;
}

export abstract class RecurringBackupService<Backup extends RecurringBackup> {
	protected abstract readonly entity: EntityClass<Backup>;

	protected constructor(
		private readonly context: RecurringBackupContext,
		private readonly backupRuns: RecurringBackupRunService<Backup>
	) {}

	protected abstract notFound(): NotFoundException;

	protected abstract readonly runsOf: BackupRuns;

	private owner(id: string): DeploymentOwner {
		return { kind: this.runsOf.ownerKind, id };
	}

	list(organizationId: string, serviceId: string): Promise<Backup[]> {
		return this.context.entityManager.find<Backup>(
			this.entity,
			this.filter({ organizationId, serviceId }),
			{ orderBy: OLDEST_FIRST as OrderDefinition<Backup> }
		);
	}

	async listAll(
		organizationId: string,
		{ cursor, limit }: CursorPageQuery,
		scopedServiceIds: readonly string[] | null
	): Promise<CursorPage<BackupListEntry<Backup>>> {
		const { entityManager } = this.context;
		const page = await findCursorPage<Backup>(entityManager, this.entity, {
			where: this.filter({
				organizationId,
				...(scopedServiceIds && { serviceId: { $in: [...scopedServiceIds] } }),
			}),
			orderBy: NEWEST_FIRST as OrderDefinition<Backup>,
			limit,
			cursor,
		});
		const [services, destinations, runs] = await Promise.all([
			serviceSummaries(
				entityManager,
				page.items.map(({ serviceId }) => serviceId)
			),
			entityManager.find(
				Destination,
				{ id: { $in: page.items.map(({ destinationId }) => destinationId) } },
				{ fields: ['name'], disableIdentityMap: true }
			),
			latestRuns(
				entityManager,
				this.runsOf,
				page.items.map(({ id }) => id)
			),
		]);
		const destinationNames = new Map(
			destinations.map(({ id, name }) => [id, name])
		);
		return {
			...page,
			items: page.items.flatMap((backup) => {
				const service = services.get(backup.serviceId);
				const destinationName = destinationNames.get(backup.destinationId);
				return service && destinationName !== undefined
					? [
							{
								backup,
								details: {
									service,
									destinationName,
									lastRun: runs.get(backup.id) ?? null,
								},
							},
						]
					: [];
			}),
		};
	}

	findOne(organizationId: string, backupId: string): Promise<Backup> {
		return this.require(this.context.entityManager, organizationId, backupId);
	}

	remove(
		organizationId: string,
		backupId: string,
		deleteFiles: boolean
	): Promise<void> {
		return this.context.entityManager.transactional(async (manager) => {
			await this.require(manager, organizationId, backupId);
			await this.discardRuns(manager, backupId);
			const backup = await this.require(
				manager,
				organizationId,
				backupId,
				LockMode.PESSIMISTIC_WRITE
			);
			await this.discardRuns(manager, backupId);
			const service = await manager.findOneOrFail(Service, {
				id: backup.serviceId,
			});
			if (deleteFiles) {
				await this.context.purges.request(manager, [backup], service.appName);
			}
			await manager.remove(backup).flush();
		});
	}

	async run(organizationId: string, backupId: string): Promise<Deployment> {
		const run = await this.context.entityManager.transactional(
			async (manager) =>
				this.backupRuns.begin(
					manager,
					await this.require(
						manager,
						organizationId,
						backupId,
						LockMode.PESSIMISTIC_WRITE
					)
				)
		);
		return this.backupRuns.launch(run);
	}

	listRuns(backupId: string): Promise<Deployment[]> {
		return this.context.deployments.listByOwner(
			this.owner(backupId),
			BACKUP_RUNS_LIST_LIMIT
		);
	}

	protected add(
		organizationId: string,
		serviceId: string,
		destinationId: string,
		build: (manager: EntityManager, service: Service) => Promise<Backup>
	): Promise<Backup> {
		return this.context.entityManager.transactional(async (manager) => {
			const service = await this.context.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			await assertDestination(manager, organizationId, destinationId);
			const count = await manager.count<Backup>(
				this.entity,
				this.filter({ serviceId })
			);
			if (count >= BACKUP_LIMITS.MAXIMUM_PER_SERVICE) {
				throw BACKUP_ERRORS.limitReached();
			}
			const backup = await build(manager, service);
			await planRecurringBackup(manager, backup);
			await manager.persist(backup).flush();
			return backup;
		});
	}

	protected change(
		organizationId: string,
		backupId: string,
		input: RecurringBackupInput,
		check: (manager: EntityManager, backup: Backup) => Promise<void>
	): Promise<Backup> {
		return this.context.entityManager.transactional(async (manager) => {
			const backup = await this.require(
				manager,
				organizationId,
				backupId,
				LockMode.PESSIMISTIC_WRITE
			);
			if (input.destinationId) {
				await assertDestination(manager, organizationId, input.destinationId);
			}
			await updateRecurringBackup(manager, backup, input);
			await check(manager, backup);
			await manager.flush();
			return backup;
		});
	}

	private discardRuns(manager: EntityManager, backupId: string): Promise<void> {
		return this.context.runs.discard(
			manager,
			[this.owner(backupId)],
			BACKUP_REASON.BACKUP_DELETED
		);
	}

	private async require(
		manager: EntityManager,
		organizationId: string,
		backupId: string,
		lockMode?: LockMode
	): Promise<Backup> {
		const backup = await manager.findOne<Backup>(
			this.entity,
			this.filter({ id: backupId, organizationId }),
			lockMode ? { lockMode } : {}
		);
		if (!backup) throw this.notFound();
		return backup;
	}

	private filter(filter: FilterQuery<RecurringBackup>): FilterQuery<Backup> {
		return filter as FilterQuery<Backup>;
	}
}

async function assertDestination(
	manager: EntityManager,
	organizationId: string,
	destinationId: string
): Promise<void> {
	const count = await manager.count(Destination, {
		id: destinationId,
		organizationId,
	});
	if (count === 0) throw DESTINATION_ERRORS.notFound();
}
