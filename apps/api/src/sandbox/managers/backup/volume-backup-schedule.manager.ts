/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TransactionPropagation } from '@mikro-orm/core';
import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { settleSequentially } from '../../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { MachineJobDispatchService } from '../../../machine-job/services/machine-job-dispatch.service';
import { OrganizationStorageCapService } from '../../../organization/services/organization-storage-cap.service';
import {
	VOLUME_BACKUP_SCHEDULE,
	VolumeBackupJobName,
} from '../../../volume/constants/volume-backup.constants';
import { VolumeBackupService } from '../../../volume/services/volume-backup.service';
import {
	SANDBOX_BACKUP_LOCK_TTL_SECONDS,
	sandboxBackupLockKey,
} from '../../constants/backup.constants';
import { dueVolumeBackups } from '../../queries/volume-backup-schedule.query';
import {
	type DueVolumeBackup,
	groupDueVolumeBackups,
} from '../../utils/volume-backup-schedule.util';

@Injectable()
export class VolumeBackupScheduleManager {
	private readonly logger = new Logger(VolumeBackupScheduleManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly configService: TypedConfigService,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly volumeBackupService: VolumeBackupService,
		private readonly machineJobDispatch: MachineJobDispatchService,
		private readonly storageCap: OrganizationStorageCapService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async scheduleRunningVolumeBackups(): Promise<void> {
		await this.redisLockProvider.runExclusive(
			VolumeBackupJobName.SCHEDULE_RUNNING,
			VOLUME_BACKUP_SCHEDULE.LOCK_TTL_SECONDS,
			async () => {
				const due = await this.findDueBackups();
				await settleSequentially(due, (backup) =>
					this.redisLockProvider.runExclusive(
						sandboxBackupLockKey(backup.sandboxId),
						SANDBOX_BACKUP_LOCK_TTL_SECONDS,
						() => this.dispatch(backup)
					)
				);
			}
		);
	}

	private async findDueBackups(): Promise<DueVolumeBackup[]> {
		const intervalMilliseconds =
			this.configService.getOrThrow('volumeBackup.intervalSeconds') *
			MILLISECONDS_PER_SECOND;
		const cutoff = new Date(
			(await databaseNow(this.entityManager)).getTime() - intervalMilliseconds
		);
		return groupDueVolumeBackups(
			await dueVolumeBackups(this.entityManager, {
				cutoff,
				organizationsAtCap: await this.storageCap.organizationsAtCap(),
				limit: VOLUME_BACKUP_SCHEDULE.VOLUME_BATCH_SIZE,
			})
		);
	}

	async backUpNow(backup: DueVolumeBackup): Promise<boolean> {
		const dispatched = await this.redisLockProvider.runExclusive(
			sandboxBackupLockKey(backup.sandboxId),
			SANDBOX_BACKUP_LOCK_TTL_SECONDS,
			async () => {
				await this.requestBackup(backup);
				return true;
			}
		);
		return dispatched === true;
	}

	private async requestBackup(backup: DueVolumeBackup): Promise<void> {
		await this.entityManager.transactional(
			async () => {
				const requests = await this.volumeBackupService.prepareForSandbox(
					backup.sandboxId,
					backup.machineId,
					backup.organizationId,
					backup.volumeIds
				);
				await this.machineJobDispatch.backupVolumes(
					{ id: backup.machineId },
					backup.sandboxId,
					requests
				);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async dispatch(backup: DueVolumeBackup): Promise<void> {
		try {
			await this.requestBackup(backup);
		} catch (error) {
			this.logger.warn(
				`Failed to schedule volume backup of sandbox ${backup.sandboxId}: ${errorMessage(error)}`
			);
		}
	}
}
