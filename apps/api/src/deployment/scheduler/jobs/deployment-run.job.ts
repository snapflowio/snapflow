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
	DEPLOYMENT_RUN_EXPIRY_EXPRESSION,
	DEPLOYMENT_RUN_EXPIRY_JOB,
} from '../../constants/deployment.constants';
import { DeploymentRunService } from '../../services/deployment-run.service';

@Injectable()
export class DeploymentRunJob {
	constructor(private readonly runs: DeploymentRunService) {}

	@ScheduledJob(DEPLOYMENT_RUN_EXPIRY_EXPRESSION, {
		name: DEPLOYMENT_RUN_EXPIRY_JOB,
	})
	expire(): Promise<void> {
		return this.runs.expireUnstarted();
	}
}
