/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { JobService } from '../../machine-job/services/job.service';
import { LOST_VOLUME_JOB } from '../constants/volume.constants';
import {
	type LostVolumeJob,
	lostVolumeJobs,
} from '../queries/lost-volume-job.query';

const MACHINE_LOST_REASON =
	'The machine went offline before it finished this volume operation';

@Injectable()
export class LostVolumeJobManager {
	private readonly logger = new Logger(LostVolumeJobManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobs: JobService
	) {}

	async cancelLostJobs(): Promise<void> {
		const lost = await lostVolumeJobs(
			this.entityManager.fork(),
			LOST_VOLUME_JOB.BATCH_SIZE
		);
		await settleSequentially(lost, (job) => this.cancel(job));
	}

	private async cancel({ id, machineId }: LostVolumeJob): Promise<void> {
		try {
			await this.entityManager
				.fork()
				.transactional((manager) =>
					this.jobs.cancel(manager, id, MACHINE_LOST_REASON)
				);
			this.logger.log(
				`Cancelled volume job ${id} of offline machine ${machineId}`
			);
		} catch (error) {
			this.logger.warn(
				`Could not cancel volume job ${id} of offline machine ${machineId}: ${errorMessage(error)}`
			);
		}
	}
}
