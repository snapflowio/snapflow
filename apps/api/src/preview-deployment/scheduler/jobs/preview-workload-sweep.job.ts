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
import { PREVIEW_WORKLOAD_SWEEP } from '../../constants/preview-deployment.constants';
import { PreviewRemovalService } from '../../services/preview-removal.service';

@Injectable()
export class PreviewWorkloadSweepJob {
	constructor(private readonly removals: PreviewRemovalService) {}

	@ScheduledJob(PREVIEW_WORKLOAD_SWEEP.expression, {
		name: PREVIEW_WORKLOAD_SWEEP.name,
	})
	sweep(): Promise<void> {
		return this.removals.sweep();
	}
}
