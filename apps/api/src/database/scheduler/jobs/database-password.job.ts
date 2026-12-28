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
import { DATABASE_PASSWORD_SETTLEMENT } from '../../constants/database-password.constants';
import { DatabasePasswordService } from '../../services/database-password.service';

@Injectable()
export class DatabasePasswordJob {
	constructor(private readonly passwords: DatabasePasswordService) {}

	@ScheduledJob(DATABASE_PASSWORD_SETTLEMENT.EXPRESSION, {
		name: DATABASE_PASSWORD_SETTLEMENT.JOB,
	})
	settle(): Promise<void> {
		return this.passwords.settlePending();
	}
}
