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
import {
	BACKUP_MAINTENANCE_EXPRESSION,
	BACKUP_PURGE_JOB,
} from '../../constants/backup.constants';
import { BackupPurgeService } from '../../services/backup-purge.service';

@Injectable()
export class BackupPurgeJob {
	constructor(private readonly purges: BackupPurgeService) {}

	@ScheduledJob(BACKUP_MAINTENANCE_EXPRESSION, { name: BACKUP_PURGE_JOB })
	purge(): Promise<void> {
		return this.purges.run();
	}
}
