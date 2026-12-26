/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { JobProjector } from '../../machine-job/decorators/job-projector.decorator';
import {
	type JobType,
	WORKLOAD_COMMAND_JOB_TYPES,
} from '../../machine-job/enums/job-type.enum';
import type {
	JobProjection,
	JobTypeProjector,
} from '../../machine-job/types/job-projection.types';
import { DeploymentRunService } from './deployment-run.service';

@JobProjector()
@Injectable()
export class DeploymentJobProjector implements JobTypeProjector {
	readonly projections: ReadonlyMap<JobType, JobProjection>;

	constructor(runs: DeploymentRunService) {
		this.projections = new Map(
			WORKLOAD_COMMAND_JOB_TYPES.map((type) => [
				type,
				(job) => runs.settle(job),
			])
		);
	}
}
