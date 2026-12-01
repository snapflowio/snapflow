/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { performance } from 'node:perf_hooks';
import {
	METRIC_ATTRIBUTE,
	METRIC_NAME,
	METRIC_UNIT,
	MILLISECONDS_PER_SECOND,
} from '../constants/metrics.constants';
import { lazyInstrument, recordOutcome } from './snapflow-meter.util';

interface InFlightRun {
	jobName: string;
	startedAt: number;
	stallAfterSeconds: number;
}

const inFlightRuns = new Set<InFlightRun>();

const jobRuns = lazyInstrument((meter) =>
	meter.createCounter(METRIC_NAME.SCHEDULED_JOB_RUNS, {
		description: 'Scheduled job runs by job and outcome',
		unit: METRIC_UNIT.RUNS,
	})
);

const jobDuration = lazyInstrument((meter) =>
	meter.createHistogram(METRIC_NAME.SCHEDULED_JOB_DURATION, {
		description: 'Wall-clock duration of scheduled job runs',
		unit: METRIC_UNIT.SECONDS,
	})
);

const inFlightGauges = lazyInstrument((meter) => {
	const age = meter.createObservableGauge(
		METRIC_NAME.SCHEDULED_JOB_IN_FLIGHT_AGE,
		{
			description: 'Age of the oldest scheduled job run still in flight',
			unit: METRIC_UNIT.SECONDS,
		}
	);
	const stallAfter = meter.createObservableGauge(
		METRIC_NAME.SCHEDULED_JOB_STALL_AFTER,
		{
			description:
				'Run age after which an in-flight scheduled job counts as stalled',
			unit: METRIC_UNIT.SECONDS,
		}
	);
	meter.addBatchObservableCallback(
		(result) => {
			for (const run of oldestRunPerJob()) {
				const attributes = { [METRIC_ATTRIBUTE.JOB_NAME]: run.jobName };
				result.observe(
					age,
					(performance.now() - run.startedAt) / MILLISECONDS_PER_SECOND,
					attributes
				);
				result.observe(stallAfter, run.stallAfterSeconds, attributes);
			}
		},
		[age, stallAfter]
	);
	return { age, stallAfter };
});

function oldestRunPerJob(): InFlightRun[] {
	const oldest = new Map<string, InFlightRun>();
	for (const run of inFlightRuns) {
		const current = oldest.get(run.jobName);
		if (!current || run.startedAt < current.startedAt) {
			oldest.set(run.jobName, run);
		}
	}
	return [...oldest.values()];
}

export function measureScheduledJob<Result>(
	jobName: string,
	stallAfterMilliseconds: number,
	run: () => Result | Promise<Result>
): Promise<Result> {
	inFlightGauges();
	const inFlight: InFlightRun = {
		jobName,
		startedAt: performance.now(),
		stallAfterSeconds: stallAfterMilliseconds / MILLISECONDS_PER_SECOND,
	};
	inFlightRuns.add(inFlight);
	return recordOutcome(run, (outcome) => {
		inFlightRuns.delete(inFlight);
		const attributes = {
			[METRIC_ATTRIBUTE.JOB_NAME]: jobName,
			[METRIC_ATTRIBUTE.OUTCOME]: outcome,
		};
		jobRuns().add(1, attributes);
		jobDuration().record(
			(performance.now() - inFlight.startedAt) / MILLISECONDS_PER_SECOND,
			attributes
		);
	});
}
