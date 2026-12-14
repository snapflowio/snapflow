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
import { Injectable, Logger } from '@nestjs/common';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import { JobService } from '../../machine-job/services/job.service';
import { backupDetachedVolumePayload } from '../../machine-job/utils/job-payloads.util';
import {
	VOLUME_RETIREMENT_BACKUP,
	VolumeBackupJobName,
} from '../constants/volume-backup.constants';
import { Volume } from '../entities/volume.entity';
import { VolumeState } from '../enums/volume-state.enum';
import { volumesAwaitingFinalBackup } from '../queries/volume-retirement.query';
import { VolumeAttachmentService } from '../services/volume-attachment.service';
import { VolumeBackupService } from '../services/volume-backup.service';

@Injectable()
export class VolumeRetirementBackupManager {
	private readonly logger = new Logger(VolumeRetirementBackupManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly volumeAttachments: VolumeAttachmentService,
		private readonly volumeBackups: VolumeBackupService,
		private readonly jobService: JobService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async backUpRetiringVolumes(): Promise<void> {
		await this.redisLockProvider.runExclusive(
			VolumeBackupJobName.BACK_UP_RETIRING,
			VOLUME_RETIREMENT_BACKUP.LOCK_TTL_SECONDS,
			async () => {
				const awaiting = await volumesAwaitingFinalBackup(
					this.entityManager,
					VOLUME_RETIREMENT_BACKUP.VOLUME_BATCH_SIZE
				);
				await settleSequentially(awaiting, async ({ volumeId, machineId }) => {
					try {
						await this.backUp(volumeId, machineId);
					} catch (error) {
						this.logger.warn(
							`Failed to queue the final backup of volume ${volumeId} on retiring machine ${machineId}: ${errorMessage(error)}`
						);
					}
				});
			}
		);
	}

	private async backUp(volumeId: string, machineId: string): Promise<void> {
		await this.entityManager.transactional(async (manager) => {
			const volume = await manager.findOne(
				Volume,
				{ id: volumeId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (
				!volume?.organizationId ||
				volume.homeMachineId !== machineId ||
				volume.state !== VolumeState.READY ||
				volume.activeAttachmentId
			) {
				return;
			}
			const machine = await manager.findOne(
				Machine,
				{ id: machineId },
				{ lockMode: LockMode.PESSIMISTIC_READ, refresh: true }
			);
			if (
				!machine?.withdrawnAt ||
				machine.state === MachineState.DECOMMISSIONED
			) {
				return;
			}
			this.volumeAttachments.claimCustody(volume, machineId);
			await manager.flush();
			const [request] = await this.volumeBackups.prepareForSandbox(
				volume.id,
				machineId,
				volume.organizationId,
				[volume.id]
			);
			await this.jobService.createJob(
				manager,
				JobType.BACKUP_DETACHED_VOLUME,
				machineId,
				ResourceType.VOLUME,
				volume.id,
				backupDetachedVolumePayload(request)
			);
			this.logger.log(
				`Queued the final backup of volume ${volume.id} before machine ${machineId} retires`
			);
		});
	}
}
