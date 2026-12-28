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
import { ROLLBACK_COPY } from '../../constants/deployment.constants';
import { RollbackCopyService } from '../../services/rollback-copy.service';

@Injectable()
export class RollbackCopyJob {
	constructor(private readonly copies: RollbackCopyService) {}

	@ScheduledJob(ROLLBACK_COPY.EXPRESSION, { name: ROLLBACK_COPY.JOB })
	copyPending(): Promise<void> {
		return this.copies.copyPending();
	}
}
