/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { BYTES_PER_GIB } from '@snapflow/schemas/common/constants/byte.constants';
import { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import { forEachConcurrently } from '../../common/utils/concurrency/for-each-concurrently.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { addSeconds } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { Destination } from '../../destination/entities/destination.entity';
import { DestinationObjectService } from '../../destination/services/destination-object.service';
import type { DestinationRetention } from '../../destination/types/destination.types';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { NotificationTriggeredEvent } from '../../notification-channel/events/notification-triggered.event';
import {
	enqueueNotification,
	notificationKey,
} from '../../notification-channel/utils/notification-outbox.util';
import { notificationServiceFields } from '../../notification-channel/utils/notification-service-fields.util';
import { Service } from '../../service/entities/service.entity';
import {
	BACKUP_FILE_DELETIONS_CONCURRENCY,
	BACKUP_MAINTENANCE_BATCH_SIZE,
	BACKUP_PRUNE_RETRY_SECONDS,
} from '../constants/backup.constants';
import type { RecurringBackup } from '../entities/recurring-backup.entity';
import type { BackupMaintenanceTarget } from '../types/recurring-backup.types';
import {
	backupFolder,
	isOwnedFile,
	ownedFilePrefix,
} from '../utils/backup-object.util';

type BackupFilter = FilterQuery<RecurringBackup>;

interface FilesToPrune {
	destination: Destination;
	prefix: string;
	retention: DestinationRetention;
}

@Injectable()
export class BackupMaintenanceService {
	private readonly logger = new Logger(BackupMaintenanceService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly objects: DestinationObjectService,
		private readonly config: TypedConfigService
	) {}

	async run(target: BackupMaintenanceTarget): Promise<void> {
		const now = await databaseNow(this.entityManager.fork());
		const overdue = { enabled: true, missingAlertAt: { $lte: now } };
		for (const backupId of await this.due(target, overdue)) {
			await this.attempt(backupId, () =>
				this.claim(target, backupId, overdue, (manager, backup) =>
					this.alert(manager, target, backup)
				)
			);
		}
		const outdated = { pruneAt: { $lte: now } };
		const retryAt = addSeconds(now, BACKUP_PRUNE_RETRY_SECONDS);
		await forEachConcurrently(
			await this.due(target, outdated),
			BACKUP_FILE_DELETIONS_CONCURRENCY,
			(backupId) =>
				this.attempt(backupId, async () => {
					const prune = await this.claim(
						target,
						backupId,
						outdated,
						(manager, backup) => filesToPrune(manager, backup, retryAt)
					);
					if (prune && (await this.prune(prune))) {
						await this.entityManager
							.fork()
							.nativeUpdate(
								target.entity,
								{ id: backupId, pruneAt: retryAt },
								{ pruneAt: null }
							);
					}
				})
		);
	}

	private async due(
		{ entity }: BackupMaintenanceTarget,
		filter: BackupFilter
	): Promise<string[]> {
		const backups = await this.entityManager.fork().find(entity, filter, {
			fields: ['id'],
			orderBy: { updatedAt: QueryOrder.ASC },
			limit: BACKUP_MAINTENANCE_BATCH_SIZE,
		});
		return backups.map(({ id }) => id);
	}

	private async attempt(
		backupId: string,
		work: () => Promise<unknown>
	): Promise<void> {
		try {
			await work();
		} catch (error) {
			this.logger.error(
				`Could not maintain backup ${backupId}: ${errorMessage(error)}`
			);
		}
	}

	private claim<Result>(
		{ entity }: BackupMaintenanceTarget,
		backupId: string,
		filter: BackupFilter,
		work: (manager: EntityManager, backup: RecurringBackup) => Promise<Result>
	): Promise<Result | null> {
		return this.entityManager.fork().transactional(async (manager) => {
			const backup = await manager.findOne(
				entity,
				{ $and: [{ id: backupId }, filter] },
				{ lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE }
			);
			return backup && work(manager, backup);
		});
	}

	private async prune({
		destination,
		prefix,
		retention,
	}: FilesToPrune): Promise<boolean> {
		try {
			await this.objects.prune(destination, prefix, retention, ({ key }) =>
				isOwnedFile(prefix, key)
			);
			return true;
		} catch (error) {
			this.logger.warn(
				`Could not delete old files of ${prefix} in destination ${destination.id}; it is tried again later: ${errorMessage(error)}`
			);
			return false;
		}
	}

	private async alert(
		manager: EntityManager,
		target: BackupMaintenanceTarget,
		backup: RecurringBackup
	): Promise<void> {
		const { id, organizationId, serviceId, missingAlertAt } = backup;
		backup.missingAlertAt = null;
		const fields = await notificationServiceFields(manager, {
			dashboardUrl: this.config.get('dashboardUrl'),
			organizationId,
			serviceId,
			tab: target.dashboardTab,
		});
		if (!fields || !backup.missingAlertDays || !missingAlertAt) return;
		await enqueueNotification(
			new NotificationTriggeredEvent(
				manager,
				organizationId,
				{
					event: NotificationEvent.BACKUP_MISSING,
					...fields,
					backupName: target.label(backup),
					days: backup.missingAlertDays,
					lastSucceededAt: backup.lastSucceededAt?.toISOString() ?? null,
				},
				notificationKey(id, missingAlertAt.toISOString())
			)
		);
	}
}

async function filesToPrune(
	manager: EntityManager,
	backup: RecurringBackup,
	retryAt: Date
): Promise<FilesToPrune | null> {
	const { keepLatestCount, maximumAgeDays, maximumTotalSizeGiB } = backup;
	if (!keepLatestCount && !maximumAgeDays && !maximumTotalSizeGiB) {
		backup.pruneAt = null;
		return null;
	}
	backup.pruneAt = retryAt;
	const service = await manager.findOneOrFail(Service, {
		id: backup.serviceId,
	});
	return {
		destination: await manager.findOneOrFail(Destination, {
			id: backup.destinationId,
		}),
		prefix: ownedFilePrefix(
			backupFolder(backup.prefix, service.appName),
			backup.appName
		),
		retention: {
			keepLatest: keepLatestCount,
			maximumAgeDays,
			maximumTotalBytes:
				maximumTotalSizeGiB && maximumTotalSizeGiB * BYTES_PER_GIB,
		},
	};
}
