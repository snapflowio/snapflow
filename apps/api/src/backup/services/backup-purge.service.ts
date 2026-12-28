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
import { Injectable, Logger } from '@nestjs/common';
import { forEachConcurrently } from '../../common/utils/concurrency/for-each-concurrently.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { addSeconds } from '../../common/utils/time.util';
import { Destination } from '../../destination/entities/destination.entity';
import { DestinationObjectService } from '../../destination/services/destination-object.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { hasLiveUpload } from '../../machine-job/queries/live-upload.query';
import {
	BACKUP_FILE_DELETIONS_CONCURRENCY,
	BACKUP_MAINTENANCE_BATCH_SIZE,
	BACKUP_PURGE,
} from '../constants/backup.constants';
import { BackupPurge } from '../entities/backup-purge.entity';
import type { RecurringBackup } from '../entities/recurring-backup.entity';
import {
	backupFolder,
	isOwnedFile,
	ownedFilePrefix,
} from '../utils/backup-object.util';

@Injectable()
export class BackupPurgeService {
	private readonly logger = new Logger(BackupPurgeService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly objects: DestinationObjectService
	) {}

	async request(
		manager: EntityManager,
		backups: readonly RecurringBackup[],
		serviceAppName: string
	): Promise<void> {
		const now = await databaseNow(manager);
		for (const { destinationId, prefix, appName } of backups) {
			manager.create(BackupPurge, {
				id: randomUUID(),
				destinationId,
				folder: backupFolder(prefix, serviceAppName),
				appName,
				nextAttemptAt: now,
			});
		}
		await manager.flush();
	}

	async run(): Promise<void> {
		const manager = this.entityManager.fork();
		const purges = await manager.find(
			BackupPurge,
			{ nextAttemptAt: { $lte: await databaseNow(manager) } },
			{
				fields: ['id'],
				orderBy: { nextAttemptAt: QueryOrder.ASC },
				limit: BACKUP_MAINTENANCE_BATCH_SIZE,
			}
		);
		await forEachConcurrently(
			purges,
			BACKUP_FILE_DELETIONS_CONCURRENCY,
			async ({ id }) => {
				try {
					await this.attempt(id);
				} catch (error) {
					this.logger.error(
						`Could not process the deletion of backup files ${id}: ${errorMessage(error)}`
					);
				}
			}
		);
	}

	private async attempt(purgeId: string): Promise<void> {
		const purge = await this.lease(purgeId);
		if (!purge) return;
		try {
			await this.purge(purge);
		} catch (error) {
			const abandoned = purge.attempts >= BACKUP_PURGE.MAXIMUM_ATTEMPTS;
			this.logger.warn(
				`${abandoned ? 'Gave up deleting' : 'Could not delete'} the backup files ${purge.folder}${purge.appName} of destination ${purge.destinationId}: ${errorMessage(error)}`
			);
			if (!abandoned) return;
		}
		await this.entityManager.fork().nativeDelete(BackupPurge, { id: purgeId });
	}

	private lease(purgeId: string): Promise<BackupPurge | null> {
		return this.entityManager.fork().transactional(async (manager) => {
			const now = await databaseNow(manager);
			const purge = await manager.findOne(
				BackupPurge,
				{ id: purgeId, nextAttemptAt: { $lte: now } },
				{ lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE }
			);
			if (!purge) return null;
			const prefix = ownedFilePrefix(purge.folder, purge.appName);
			if (await hasLiveUpload(manager, purge.destinationId, prefix)) {
				purge.nextAttemptAt = retryAt(now, purge.attempts + 1);
				return null;
			}
			purge.attempts += 1;
			purge.nextAttemptAt = retryAt(now, purge.attempts);
			return purge;
		});
	}

	private async purge({
		destinationId,
		folder,
		appName,
	}: BackupPurge): Promise<void> {
		const destination = await this.entityManager
			.fork()
			.findOneOrFail(Destination, { id: destinationId });
		const prefix = ownedFilePrefix(folder, appName);
		await this.objects.removeMatching(destination, prefix, ({ key }) =>
			isOwnedFile(prefix, key)
		);
	}
}

function retryAt(now: Date, attempts: number): Date {
	return addSeconds(
		now,
		Math.min(
			BACKUP_PURGE.FIRST_RETRY_SECONDS * 2 ** (attempts - 1),
			BACKUP_PURGE.MAXIMUM_RETRY_SECONDS
		)
	);
}
