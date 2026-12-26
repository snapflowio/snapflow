/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	int32,
	nonnegativeInteger,
	quantity,
} from '../../common/dto/fields/number.field';
import {
	LATENCY_BUCKET_COUNT,
	LATENCY_BUCKET_LIMITS_MILLISECONDS,
	REQUEST_METRIC_LIMITS,
} from '../constants/metric.constants';

const count = int32.nonnegative();

const requestMetricSampleSchema = contract(
	'RequestMetricSample',
	z.strictObject({
		serviceId: z.uuid(),
		startedAt: offsetDateTime.meta({
			description: 'Start of the minute the responses belong to',
		}),
		successes: count,
		redirects: count,
		clientErrors: count,
		serverErrors: count,
		latencyCounts: z
			.array(count)
			.length(LATENCY_BUCKET_COUNT)
			.meta({
				description: `Responses of the service by time to the first byte, with upper limits of ${LATENCY_BUCKET_LIMITS_MILLISECONDS.join(', ')} milliseconds and one bucket for the rest`,
			}),
	})
);

export const requestMetricsReportSchema = contract(
	'RequestMetricsReport',
	z.strictObject({
		reporterId: z.uuid().meta({
			description:
				'Identifier the Edge process picks at startup; a minute reported twice by the same process counts once',
		}),
		samples: z
			.array(requestMetricSampleSchema)
			.nonempty()
			.max(REQUEST_METRIC_LIMITS.MAXIMUM_SAMPLES_PER_REPORT),
	})
);

export type RequestMetricsReportDto = z.output<
	typeof requestMetricsReportSchema
>;

const latency = z.number().nonnegative().nullable();

const requestTotalsShape = {
	successes: quantity('Responses with status 1xx or 2xx'),
	redirects: quantity('Responses with status 3xx'),
	clientErrors: quantity('Responses with status 4xx'),
	serverErrors: quantity(
		'Responses with status 5xx, including those sent because the service could not be reached'
	),
	typicalLatencyMilliseconds: latency.meta({
		description:
			'Estimated median time to the first byte; null without responses of the service',
	}),
	slowLatencyMilliseconds: latency.meta({
		description:
			'Estimated time to the first byte that 95% of the responses stay under',
	}),
};

const requestTotalsSchema = contract(
	'RequestTotals',
	z.object(requestTotalsShape)
);

export type RequestTotalsDto = z.input<typeof requestTotalsSchema>;

const requestMetricPointSchema = contract(
	'RequestMetricPoint',
	z.object({ time: z.iso.datetime(), ...requestTotalsShape })
);

export const requestMetricsSchema = contract(
	'RequestMetrics',
	z.object({
		intervalSeconds: nonnegativeInteger.meta({
			description: 'Seconds each point covers',
		}),
		totals: requestTotalsSchema,
		points: z.array(requestMetricPointSchema),
	})
);

export type RequestMetricsDto = z.input<typeof requestMetricsSchema>;
