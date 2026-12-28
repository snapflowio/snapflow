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
import { PREVIEW_RECOVERY } from '../../constants/preview-deployment.constants';
import { PreviewRecoveryService } from '../../services/preview-recovery.service';

@Injectable()
export class PreviewRecoveryJob {
	constructor(private readonly recovery: PreviewRecoveryService) {}

	@ScheduledJob(PREVIEW_RECOVERY.expression, {
		name: PREVIEW_RECOVERY.name,
		exclusive: { leaseSeconds: PREVIEW_RECOVERY.lockTtlSeconds },
	})
	sweep(): Promise<void> {
		return this.recovery.sweep();
	}
}
