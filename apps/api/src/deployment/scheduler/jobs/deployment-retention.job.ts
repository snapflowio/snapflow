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
	DEPLOYMENT_RETENTION_EXPRESSION,
	DEPLOYMENT_RETENTION_JOB,
} from '../../constants/deployment.constants';
import { DeploymentRetentionService } from '../../services/deployment-retention.service';

@Injectable()
export class DeploymentRetentionJob {
	constructor(private readonly retention: DeploymentRetentionService) {}

	@ScheduledJob(DEPLOYMENT_RETENTION_EXPRESSION, {
		name: DEPLOYMENT_RETENTION_JOB,
	})
	prune(): Promise<void> {
		return this.retention.prune();
	}
}
