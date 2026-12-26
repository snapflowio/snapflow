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
	ROLLBACK_DISCARD_EXPRESSION,
	ROLLBACK_DISCARD_JOB,
} from '../../constants/deployment.constants';
import { RollbackRemovalService } from '../../services/rollback-removal.service';

@Injectable()
export class RollbackDiscardJob {
	constructor(private readonly removal: RollbackRemovalService) {}

	@ScheduledJob(ROLLBACK_DISCARD_EXPRESSION, {
		name: ROLLBACK_DISCARD_JOB,
	})
	discardRemoved(): Promise<void> {
		return this.removal.discardRemoved();
	}
}
