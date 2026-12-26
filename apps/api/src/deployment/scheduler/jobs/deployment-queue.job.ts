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
	DEPLOYMENT_QUEUE_JOB,
	DEPLOYMENT_QUEUE_POLL_EXPRESSION,
} from '../../constants/deployment.constants';
import { DeploymentRunnerService } from '../../services/deployment-runner.service';

@Injectable()
export class DeploymentQueueJob {
	constructor(private readonly runner: DeploymentRunnerService) {}

	@ScheduledJob(DEPLOYMENT_QUEUE_POLL_EXPRESSION, {
		name: DEPLOYMENT_QUEUE_JOB,
	})
	dispatch(): Promise<void> {
		return this.runner.dispatch();
	}
}
