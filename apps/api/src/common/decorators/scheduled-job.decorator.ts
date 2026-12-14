/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { applyDecorators, SetMetadata } from '@nestjs/common';
import { Cron, type CronOptions } from '@nestjs/schedule';
import {
	runWithStatementBudget,
	scheduledJobPeriodMilliseconds,
	scheduledJobStatementBudgetMilliseconds,
} from '../../infra/database/utils/statement-budget.util';
import { SCHEDULED_JOB_STALL_PERIODS } from '../../infra/metrics/constants/metrics.constants';
import { measureScheduledJob } from '../../infra/metrics/utils/scheduled-job-metrics.util';
import {
	SCHEDULED_JOB_METADATA,
	type ScheduledJobMetadata,
} from '../constants/scheduled-job.constants';

type CronJobOptions = CronOptions extends infer Options
	? Options extends CronOptions
		? Omit<Options, 'disabled' | 'initialDelay'>
		: never
	: never;

type MaintenancePolicy =
	| { readonly maintenanceExempt?: false }
	| { readonly maintenanceExempt: true; readonly name: string };

type ScheduledJobOptions = CronJobOptions & MaintenancePolicy;

function MeasuredJob(
	name: string | undefined,
	periodMilliseconds: number
): MethodDecorator {
	const statementBudgetMilliseconds =
		scheduledJobStatementBudgetMilliseconds(periodMilliseconds);
	const stallAfterMilliseconds =
		periodMilliseconds * SCHEDULED_JOB_STALL_PERIODS;
	return (target, propertyKey, descriptor: PropertyDescriptor) => {
		const original: unknown = descriptor.value;
		if (typeof original !== 'function') return;
		const jobName = name ?? `${target.constructor.name}.${String(propertyKey)}`;
		descriptor.value = function measured(this: unknown, ...args: unknown[]) {
			return runWithStatementBudget(statementBudgetMilliseconds, () =>
				measureScheduledJob(jobName, stallAfterMilliseconds, () =>
					original.apply(this, args)
				)
			);
		};
	};
}

export function ScheduledJob(
	expression: string,
	options: ScheduledJobOptions = {}
): MethodDecorator {
	const { maintenanceExempt = false, ...cronOptions } = options;
	const metadata: ScheduledJobMetadata = {
		name: cronOptions.name,
		maintenanceExempt,
	};
	return applyDecorators(
		MeasuredJob(cronOptions.name, scheduledJobPeriodMilliseconds(expression)),
		Cron(expression, {
			waitForCompletion: true,
			...cronOptions,
			disabled: true,
		}),
		SetMetadata(SCHEDULED_JOB_METADATA, metadata)
	);
}
