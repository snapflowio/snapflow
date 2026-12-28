/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { CRON_DISPATCH_EXPRESSION } from '../../../infra/cron-dispatch/constants/cron-dispatch.constants';
import { CronDispatchService } from '../../../infra/cron-dispatch/services/cron-dispatch.service';
import { VOLUME_ARCHIVE_DISPATCH_JOB } from '../../constants/volume-archive.constants';
import { VolumeArchiveRunService } from '../../services/volume-archive-run.service';

@Injectable()
export class VolumeArchiveDispatchJob {
	constructor(
		private readonly dispatcher: CronDispatchService,
		private readonly runs: VolumeArchiveRunService
	) {}

	@ScheduledJob(CRON_DISPATCH_EXPRESSION, { name: VOLUME_ARCHIVE_DISPATCH_JOB })
	dispatch(): Promise<void> {
		return this.dispatcher.dispatch(this.runs);
	}
}
