/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { pollUntil } from '../../common/utils/concurrency/poll-until.util';
import {
	JOB_SETTLEMENT_POLL_MILLISECONDS,
	TERMINAL_JOB_STATUSES,
} from '../constants/job-execution.constants';
import { Job } from '../entities/job.entity';
import { JobStatus } from '../enums/job-status.enum';
import { JobService } from './job.service';

export interface JobSettlement {
	timeoutSeconds: number;
	abandonReason: string;
	signal?: AbortSignal;
	interruption?: AbortSignal;
	assertNeeded?: () => Promise<void>;
}

@Injectable()
export class JobSettlementService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobs: JobService
	) {}

	async settle(
		jobId: string,
		{
			timeoutSeconds,
			abandonReason,
			signal,
			interruption,
			assertNeeded,
		}: JobSettlement
	): Promise<Job | null> {
		try {
			const job = await this.poll(jobId, timeoutSeconds, signal, assertNeeded);
			if (job) return job;
			await this.abandon(jobId, abandonReason);
			return await this.entityManager
				.fork()
				.findOne(Job, { id: jobId, status: JobStatus.COMPLETED });
		} catch (error) {
			if (!interruption?.aborted) await this.abandon(jobId, abandonReason);
			throw error;
		}
	}

	private poll(
		jobId: string,
		timeoutSeconds: number,
		signal?: AbortSignal,
		assertNeeded?: () => Promise<void>
	): Promise<Job | null> {
		return pollUntil(
			async () => {
				const job = await this.entityManager
					.fork()
					.findOneOrFail(Job, { id: jobId });
				if (TERMINAL_JOB_STATUSES.has(job.status)) return job;
				await assertNeeded?.();
				return null;
			},
			{
				timeoutMilliseconds: timeoutSeconds * MILLISECONDS_PER_SECOND,
				intervalMilliseconds: JOB_SETTLEMENT_POLL_MILLISECONDS,
				signal,
			}
		);
	}

	private abandon(jobId: string, reason: string): Promise<void> {
		return this.entityManager
			.fork()
			.transactional((manager) => this.jobs.cancel(manager, jobId, reason));
	}
}
