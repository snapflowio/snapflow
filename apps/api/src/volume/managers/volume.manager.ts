/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	LockMode,
	RequestContext,
	TransactionPropagation,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { isRetryableWorkerError } from '../../common/utils/error/classify-exception.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { sanitizeWorkerError } from '../../common/utils/error/sanitize-worker-error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { machineRetired } from '../../machine/utils/machine-lock.util';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import { JobService } from '../../machine-job/services/job.service';
import { WORKLOAD_WORKER_LIMITS } from '../../workload/constants/workload.constants';
import { Volume } from '../entities/volume.entity';
import { VolumeState } from '../enums/volume-state.enum';
import {
	markVolumeDeleted,
	scheduleDeletionRetry,
} from '../utils/volume-deletion.util';
import { changeVolumeHome } from '../utils/volume-home.util';

const RELEASED_REASON =
	'The disk of this volume was released because the balance ran out. Its last backup is kept: deploy the service again or restore the volume to get the data back.';
const DELETION_SCHEDULE_FAILURE_REASON =
	'The volume deletion could not be scheduled because of an internal error';

@Injectable()
export class VolumeManager {
	private readonly logger = new Logger(VolumeManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobService: JobService
	) {}

	async processPendingVolumes(): Promise<void> {
		await RequestContext.create(this.entityManager, () =>
			this.processPendingVolumesInContext()
		);
	}

	private async processPendingVolumesInContext(): Promise<void> {
		const pending = await this.entityManager.find(
			Volume,
			{
				state: VolumeState.PENDING_DELETE,
				activeAttachmentId: null,
				$or: [
					{ deletionRetryAt: null },
					{
						deletionRetryAt: {
							$lte: await databaseNow(this.entityManager),
						},
					},
				],
			},
			{
				fields: ['id'],
				orderBy: { createdAt: 'ASC', id: 'ASC' },
				limit: WORKLOAD_WORKER_LIMITS.volumeDeletionBatchSize,
			}
		);
		for (const volume of pending) {
			await this.scheduleDeletion(volume.id);
		}
	}

	async releaseDisk(manager: EntityManager, volume: Volume): Promise<void> {
		await changeVolumeHome(manager, volume, null);
		volume.state = VolumeState.RELEASED;
		volume.errorReason = RELEASED_REASON;
	}

	private async deleteDisk(
		manager: EntityManager,
		{ id, homeMachineId }: Volume
	): Promise<boolean> {
		if (!homeMachineId || (await machineRetired(manager, homeMachineId))) {
			return false;
		}
		await this.jobService.createJob(
			manager,
			JobType.DELETE_VOLUME,
			homeMachineId,
			ResourceType.VOLUME,
			id
		);
		return true;
	}

	async scheduleDeletion(volumeId: string): Promise<void> {
		try {
			await this.entityManager.transactional(
				async (manager): Promise<void> => {
					const volume = await manager.findOne(
						Volume,
						{ id: volumeId },
						{ lockMode: LockMode.PESSIMISTIC_WRITE }
					);
					if (
						volume?.state !== VolumeState.PENDING_DELETE ||
						volume.activeAttachmentId
					) {
						return;
					}
					if (await this.deleteDisk(manager, volume)) {
						volume.state = VolumeState.DELETING;
					} else {
						markVolumeDeleted(volume);
					}
				},
				{ propagation: TransactionPropagation.REQUIRED }
			);
		} catch (error) {
			if (isRetryableWorkerError(error)) {
				this.logger.warn(
					`Transient error scheduling the deletion of volume ${volumeId}, retrying on the next tick: ${errorMessage(error)}`
				);
				return;
			}
			this.logger.error(
				`Failed to schedule deletion for ${volumeId}: ${errorMessage(error)}`
			);
			await this.entityManager.transactional(
				async (manager) => {
					const volume = await manager.findOne(
						Volume,
						{ id: volumeId, state: VolumeState.PENDING_DELETE },
						{ lockMode: LockMode.PESSIMISTIC_WRITE }
					);
					if (!volume) return;

					scheduleDeletionRetry(
						volume,
						sanitizeWorkerError(error, DELETION_SCHEDULE_FAILURE_REASON),
						await databaseNow(manager)
					);
				},
				{ propagation: TransactionPropagation.REQUIRED }
			);
		}
	}
}
