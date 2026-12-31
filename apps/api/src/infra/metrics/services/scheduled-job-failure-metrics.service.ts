/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Injectable,
	Logger,
	type OnApplicationBootstrap,
	type OnModuleDestroy,
} from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import type { BatchObservableCallback } from '@opentelemetry/api';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { Redis } from 'ioredis';
import { errorMessage } from '../../../common/utils/error/error.util';
import {
	METRIC_ATTRIBUTE,
	METRIC_NAME,
	METRIC_UNIT,
	MetricOutcome,
	SCHEDULED_JOB_FAILING_SINCE_KEY,
} from '../constants/metrics.constants';
import {
	recordScheduledJobOutcomesWith,
	registeredScheduledJobs,
} from '../utils/scheduled-job-metrics.util';
import { lazyInstrument } from '../utils/snapflow-meter.util';

const NOT_FAILING = 0;

const failureInstruments = lazyInstrument((meter) => ({
	meter,
	failingSince: meter.createObservableGauge(
		METRIC_NAME.SCHEDULED_JOB_FAILING_SINCE,
		{
			description:
				'Unix time of the first failed run of a scheduled job that has not succeeded since; 0 while its latest run succeeded',
			unit: METRIC_UNIT.SECONDS,
		}
	),
}));

@Injectable()
export class ScheduledJobFailureMetricsService
	implements OnApplicationBootstrap, OnModuleDestroy
{
	private readonly logger = new Logger(ScheduledJobFailureMetricsService.name);

	constructor(@InjectRedis() private readonly redis: Redis) {}

	private readonly record = async (
		jobName: string,
		outcome: MetricOutcome
	): Promise<void> => {
		try {
			if (outcome === MetricOutcome.FAILURE) {
				await this.redis.hsetnx(
					SCHEDULED_JOB_FAILING_SINCE_KEY,
					jobName,
					Math.floor(Date.now() / MILLISECONDS_PER_SECOND)
				);
			} else {
				await this.redis.hdel(SCHEDULED_JOB_FAILING_SINCE_KEY, jobName);
			}
		} catch (error) {
			this.logger.warn(
				`Could not record the ${outcome} of scheduled job ${jobName}: ${errorMessage(error)}`
			);
		}
	};

	private readonly observe: BatchObservableCallback = async (result) => {
		const { failingSince } = failureInstruments();
		const failing = await this.redis.hgetall(SCHEDULED_JOB_FAILING_SINCE_KEY);
		for (const jobName of registeredScheduledJobs()) {
			result.observe(failingSince, Number(failing[jobName] ?? NOT_FAILING), {
				[METRIC_ATTRIBUTE.JOB_NAME]: jobName,
			});
		}
	};

	onApplicationBootstrap(): void {
		const { meter, failingSince } = failureInstruments();
		meter.addBatchObservableCallback(this.observe, [failingSince]);
		recordScheduledJobOutcomesWith(this.record);
	}

	onModuleDestroy(): void {
		const { meter, failingSince } = failureInstruments();
		meter.removeBatchObservableCallback(this.observe, [failingSince]);
		recordScheduledJobOutcomesWith(undefined);
	}
}
