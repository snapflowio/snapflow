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
import { Machine } from '../../machine/entities/machine.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { VOLUME_RETIREMENT_BACKUP } from '../constants/volume-backup.constants';
import { Volume } from '../entities/volume.entity';
import { VolumeState } from '../enums/volume-state.enum';
import { volumesAwaitingFinalBackup } from '../queries/volume-retirement.query';
import { VolumeCheckpointService } from '../services/volume-checkpoint.service';

@Injectable()
export class VolumeRetirementBackupManager {
	private readonly logger = new Logger(VolumeRetirementBackupManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly checkpoints: VolumeCheckpointService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async backUpRetiringVolumes(): Promise<void> {
		const awaiting = await volumesAwaitingFinalBackup(
			this.entityManager,
			VOLUME_RETIREMENT_BACKUP.VOLUME_BATCH_SIZE
		);
		await settleSequentially(awaiting, async ({ volumeId, machineId }) => {
			try {
				await this.backUp(volumeId, machineId);
			} catch (error) {
				this.logger.warn(
					`Failed to queue the final backup of volume ${volumeId} on machine ${machineId}: ${errorMessage(error)}`
				);
			}
		});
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
			if (!machine || machine.state === MachineState.DECOMMISSIONED) return;
			await this.checkpoints.queueBackup(
				manager,
				volume,
				machineId,
				volume.organizationId,
				{ yieldsToAttachment: !machine.withdrawnAt }
			);
			this.logger.log(
				`Queued the detached backup of volume ${volume.id} on machine ${machineId}`
			);
		});
	}
}
