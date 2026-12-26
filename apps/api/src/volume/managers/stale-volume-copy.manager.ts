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
import { addMinutes } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { machineRetired } from '../../machine/utils/machine-lock.util';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import { JobService } from '../../machine-job/services/job.service';
import { STALE_VOLUME_COPY } from '../constants/volume.constants';
import { StaleVolumeCopy } from '../entities/stale-volume-copy.entity';
import { Volume } from '../entities/volume.entity';
import {
	COPY_KEEPING_STATES,
	dueStaleVolumeCopies,
	type StaleVolumeCopyKey,
} from '../queries/stale-volume-copy.query';

@Injectable()
export class StaleVolumeCopyManager {
	private readonly logger = new Logger(StaleVolumeCopyManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobs: JobService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async deleteStaleCopies(): Promise<void> {
		const due = await dueStaleVolumeCopies(
			this.entityManager,
			STALE_VOLUME_COPY.BATCH_SIZE
		);
		await settleSequentially(due, async (copy) => {
			try {
				await this.delete(copy);
			} catch (error) {
				this.logger.warn(
					`Could not queue the deletion of the stale copy of volume ${copy.volumeId} on machine ${copy.machineId}: ${errorMessage(error)}`
				);
			}
		});
	}

	private async delete({
		volumeId,
		machineId,
	}: StaleVolumeCopyKey): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const volume = await manager.findOneOrFail(
				Volume,
				{ id: volumeId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			const copy = await manager.findOne(StaleVolumeCopy, {
				volumeId,
				machineId,
			});
			if (!copy || COPY_KEEPING_STATES.includes(volume.state)) return;
			if (await machineRetired(manager, machineId)) {
				manager.remove(copy);
				return;
			}
			copy.nextAttemptAt = addMinutes(
				await databaseNow(manager),
				STALE_VOLUME_COPY.RETRY_MINUTES
			);
			await this.jobs.createJob(
				manager,
				JobType.DELETE_VOLUME,
				machineId,
				ResourceType.VOLUME,
				volumeId
			);
		});
	}
}
