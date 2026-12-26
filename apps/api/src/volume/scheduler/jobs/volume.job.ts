/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import {
	LOST_VOLUME_JOB,
	STALE_VOLUME_COPY,
	VOLUME_DELETION,
} from '../../constants/volume.constants';
import { LostVolumeJobManager } from '../../managers/lost-volume-job.manager';
import { StaleVolumeCopyManager } from '../../managers/stale-volume-copy.manager';
import { VolumeManager } from '../../managers/volume.manager';

@Injectable()
export class VolumeJob {
	constructor(
		private readonly volumeManager: VolumeManager,
		private readonly staleCopies: StaleVolumeCopyManager,
		private readonly lostJobs: LostVolumeJobManager
	) {}

	@ScheduledJob(CronExpression.EVERY_5_SECONDS, {
		exclusive: {
			key: VOLUME_DELETION.LOCK_KEY,
			leaseSeconds: VOLUME_DELETION.LOCK_TTL_SECONDS,
		},
	})
	processPendingVolumes(): Promise<void> {
		return this.volumeManager.processPendingVolumes();
	}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: STALE_VOLUME_COPY.JOB,
		exclusive: { leaseSeconds: STALE_VOLUME_COPY.LOCK_TTL_SECONDS },
	})
	deleteStaleCopies(): Promise<void> {
		return this.staleCopies.deleteStaleCopies();
	}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: LOST_VOLUME_JOB.JOB,
		exclusive: { leaseSeconds: LOST_VOLUME_JOB.LOCK_TTL_SECONDS },
	})
	cancelLostJobs(): Promise<void> {
		return this.lostJobs.cancelLostJobs();
	}
}
