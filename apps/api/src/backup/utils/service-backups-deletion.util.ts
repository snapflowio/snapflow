/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityClass, FilterQuery } from '@mikro-orm/core';
import type { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import type { DeploymentOwner } from '../../deployment/types/deployment-owner.types';
import type { ServiceDeletingEvent } from '../../service/events/service-deleting.event';
import { BACKUP_REASON } from '../constants/backup.constants';
import type { RecurringBackup } from '../entities/recurring-backup.entity';
import type { BackupPurgeService } from '../services/backup-purge.service';

export interface ServiceBackupsDeletion {
	entity: EntityClass<RecurringBackup>;
	ownerKind: DeploymentOwner['kind'];
	runs: DeploymentRunService;
	purges: BackupPurgeService;
}

export async function deleteServiceBackups(
	{ manager, service, deleteBackupFiles }: ServiceDeletingEvent,
	{ entity, ownerKind, runs, purges }: ServiceBackupsDeletion
): Promise<void> {
	const owned: FilterQuery<RecurringBackup> = { serviceId: service.id };
	const backups = await manager.find(entity, owned);
	await runs.discard(
		manager,
		backups.map(({ id }) => ({ kind: ownerKind, id })),
		BACKUP_REASON.SERVICE_DELETED
	);
	if (deleteBackupFiles) {
		await purges.request(manager, backups, service.appName);
	}
}
