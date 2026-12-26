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
	DATABASE_IMPORT_SWEEP_EXPRESSION,
	DATABASE_IMPORT_SWEEP_JOB,
} from '../../constants/service-backup.constants';
import { DatabaseImportService } from '../../services/database-import.service';

@Injectable()
export class DatabaseImportSweepJob {
	constructor(private readonly imports: DatabaseImportService) {}

	@ScheduledJob(DATABASE_IMPORT_SWEEP_EXPRESSION, {
		name: DATABASE_IMPORT_SWEEP_JOB,
	})
	sweep(): Promise<void> {
		return this.imports.sweep();
	}
}
