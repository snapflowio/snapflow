/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { CronTime } from 'cron';
import {
	POSTGRES_MAXIMUM_STATEMENT_TIMEOUT_MILLISECONDS,
	SCHEDULED_JOB_STATEMENT_BUDGET_PERIODS,
} from '../constants/query-cancellation.constants';

const CONSECUTIVE_RUNS = 2;

const statementBudgets = new AsyncLocalStorage<number>();

export function runWithStatementBudget<Result>(
	budgetMilliseconds: number,
	work: () => Result
): Result {
	return statementBudgets.run(budgetMilliseconds, work);
}

export function scopedStatementBudgetMilliseconds(): number | undefined {
	return statementBudgets.getStore();
}

export function scheduledJobPeriodMilliseconds(cronExpression: string): number {
	const [first, second] = new CronTime(cronExpression).sendAt(CONSECUTIVE_RUNS);
	return second.toMillis() - first.toMillis();
}

export function scheduledJobStatementBudgetMilliseconds(
	periodMilliseconds: number
): number {
	return Math.min(
		periodMilliseconds * SCHEDULED_JOB_STATEMENT_BUDGET_PERIODS,
		POSTGRES_MAXIMUM_STATEMENT_TIMEOUT_MILLISECONDS
	);
}
