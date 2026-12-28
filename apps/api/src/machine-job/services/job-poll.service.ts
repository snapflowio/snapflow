/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { ControlWakeService } from '../../infra/control-wake/services/control-wake.service';
import { MACHINE_JOB_WAKE_TOPIC } from '../../machine/constants/machine-job-wake.constants';
import { MachineJobApiErrorCode } from '../enums/machine-job-api-error-code.enum';
import {
	type JobClaim,
	type JobClaimResult,
	JobLeaseService,
} from './job-lease.service';

const NOTHING_CLAIMED: JobClaimResult = { jobs: [], revokedJobIds: [] };

const SHUTDOWN_MESSAGE =
	'Job polling is paused while Snapflow restarts. Poll again in a few seconds.';

@Injectable()
export class JobPollService {
	constructor(
		private readonly jobLeaseService: JobLeaseService,
		private readonly wakes: ControlWakeService
	) {}

	async pollJobs(
		claim: JobClaim,
		timeoutSeconds: number,
		abortSignal: AbortSignal | undefined
	): Promise<JobClaimResult> {
		this.assertAvailable();
		if (abortSignal?.aborted) return NOTHING_CLAIMED;
		const wakeVersion = this.wakes.capture(
			MACHINE_JOB_WAKE_TOPIC,
			claim.machineId
		);
		const claimed = await this.jobLeaseService.claim(claim);
		if (claimed.jobs.length > 0 || claimed.revokedJobIds.length > 0) {
			return claimed;
		}
		await this.wakes.waitForChange(
			MACHINE_JOB_WAKE_TOPIC,
			claim.machineId,
			wakeVersion,
			timeoutSeconds * MILLISECONDS_PER_SECOND,
			abortSignal
		);
		if (abortSignal?.aborted) return NOTHING_CLAIMED;
		this.assertAvailable();
		return this.jobLeaseService.claim(claim);
	}

	private assertAvailable(): void {
		if (this.wakes.isStopping()) {
			throw new ServiceUnavailableException(
				apiError(MachineJobApiErrorCode.POLLING_UNAVAILABLE, SHUTDOWN_MESSAGE)
			);
		}
	}
}
