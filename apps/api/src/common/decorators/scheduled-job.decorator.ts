/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { applyDecorators, Inject, SetMetadata } from '@nestjs/common';
import { Cron, type CronOptions } from '@nestjs/schedule';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import {
	runWithStatementBudget,
	scheduledJobPeriodMilliseconds,
	scheduledJobStatementBudgetMilliseconds,
} from '../../infra/database/utils/statement-budget.util';
import {
	MetricOutcome,
	SCHEDULED_JOB_SKIPPED_OUTCOME,
	SCHEDULED_JOB_STALL_PERIODS,
} from '../../infra/metrics/constants/metrics.constants';
import {
	countUnleasedScheduledJob,
	measureScheduledJob,
	registerScheduledJob,
} from '../../infra/metrics/utils/scheduled-job-metrics.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import {
	SCHEDULED_JOB_METADATA,
	type ScheduledJobMetadata,
} from '../constants/scheduled-job.constants';
import { runWithAbortSignal } from '../utils/concurrency/abort-scope.util';
import {
	processInterruptionSignal,
	processStopping,
	trackProcessWork,
} from '../utils/concurrency/process-shutdown.util';

type CronJobOptions = CronOptions extends infer Options
	? Options extends CronOptions
		? Omit<Options, 'disabled' | 'initialDelay'>
		: never
	: never;

type MaintenancePolicy =
	| { readonly maintenanceExempt?: false }
	| { readonly maintenanceExempt: true; readonly name: string };

interface ExclusiveLease {
	readonly leaseSeconds: number;
	readonly key?: string;
}

type ScheduledJobOptions = CronJobOptions &
	MaintenancePolicy & {
		readonly exclusive?: ExclusiveLease;
		readonly maximumRunSeconds?: number;
	};

const JOB_LOCKS = Symbol('scheduled-job-locks');

interface LockedJob {
	readonly [JOB_LOCKS]: RedisLockProvider;
}

interface JobRunOptions {
	readonly name: string | undefined;
	readonly periodMilliseconds: number;
	readonly exclusive: ExclusiveLease | undefined;
	readonly maximumRunSeconds: number;
}

function scheduledJobName(
	name: string | undefined,
	target: object,
	propertyKey: PropertyKey
): string {
	return name ?? `${target.constructor.name}.${String(propertyKey)}`;
}

async function runHoldingLease<Result>(
	locks: RedisLockProvider,
	jobName: string,
	{ key, leaseSeconds }: ExclusiveLease,
	run: () => Promise<Result>
): Promise<Result | undefined> {
	let leased = false;
	try {
		const result = await locks.runExclusive(
			key ?? jobName,
			leaseSeconds,
			() => {
				leased = true;
				return run();
			}
		);
		if (!leased) {
			countUnleasedScheduledJob(jobName, SCHEDULED_JOB_SKIPPED_OUTCOME);
		}
		return result;
	} catch (error) {
		if (!leased) countUnleasedScheduledJob(jobName, MetricOutcome.FAILURE);
		throw error;
	}
}

function JobRun({
	name,
	periodMilliseconds,
	exclusive,
	maximumRunSeconds,
}: JobRunOptions): MethodDecorator {
	const statementBudgetMilliseconds =
		scheduledJobStatementBudgetMilliseconds(periodMilliseconds);
	const stallAfterMilliseconds = Math.max(
		periodMilliseconds * SCHEDULED_JOB_STALL_PERIODS,
		maximumRunSeconds * MILLISECONDS_PER_SECOND
	);
	return (target, propertyKey, descriptor: PropertyDescriptor) => {
		const original: unknown = descriptor.value;
		if (typeof original !== 'function') return;
		const jobName = scheduledJobName(name, target, propertyKey);
		registerScheduledJob(jobName);
		if (exclusive) Inject(RedisLockProvider)(target, JOB_LOCKS);
		descriptor.value = function scheduledJob(
			this: LockedJob,
			...args: unknown[]
		) {
			if (processStopping()) return Promise.resolve();
			const measured = () =>
				runWithStatementBudget(statementBudgetMilliseconds, () =>
					measureScheduledJob(jobName, stallAfterMilliseconds, () =>
						original.apply(this, args)
					)
				);
			return trackProcessWork(
				jobName,
				runWithAbortSignal(processInterruptionSignal(), async () =>
					exclusive
						? runHoldingLease(this[JOB_LOCKS], jobName, exclusive, measured)
						: measured()
				)
			);
		};
	};
}

export function ScheduledJob(
	expression: string,
	options: ScheduledJobOptions = {}
): MethodDecorator {
	const {
		maintenanceExempt = false,
		exclusive,
		maximumRunSeconds = 0,
		...cronOptions
	} = options;
	const metadata: ScheduledJobMetadata = {
		name: cronOptions.name,
		maintenanceExempt,
	};
	return applyDecorators(
		JobRun({
			name: cronOptions.name,
			periodMilliseconds: scheduledJobPeriodMilliseconds(expression),
			exclusive,
			maximumRunSeconds,
		}),
		Cron(expression, {
			waitForCompletion: true,
			...cronOptions,
			disabled: true,
		}),
		SetMetadata(SCHEDULED_JOB_METADATA, metadata)
	);
}
