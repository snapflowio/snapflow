/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	int64,
	nonnegativeInteger,
} from '../../common/dto/fields/number.field';

const byteCount = int64.nonnegative();

export const containerMetricPointSchema = contract(
	'ContainerMetricPoint',
	z.object({
		time: z.iso.datetime(),
		cpuPercent: z.number().nonnegative().meta({
			description:
				'CPU used since the previous point, in percent of one virtual CPU',
		}),
		memoryBytes: byteCount.meta({
			description: 'Average memory in use since the previous point',
		}),
		memoryLimitBytes: byteCount,
		blockReadBytes: byteCount.meta({
			description: 'Bytes read from block devices since the container started',
		}),
		blockWriteBytes: byteCount.meta({
			description: 'Bytes written to block devices since the container started',
		}),
		networkRxBytes: byteCount.meta({
			description: 'Bytes received by the container network namespace',
		}),
		networkTxBytes: byteCount.meta({
			description: 'Bytes sent by the container network namespace',
		}),
		pids: byteCount,
	})
);

export type ContainerMetricPointDto = z.input<
	typeof containerMetricPointSchema
>;

export const containerMetricSeriesSchema = contract(
	'ContainerMetricSeries',
	z.object({
		workloadId: z.uuid(),
		replicaIndex: nonnegativeInteger,
		container: z.string(),
		points: z.array(containerMetricPointSchema),
	})
);

export type ContainerMetricSeriesDto = z.input<
	typeof containerMetricSeriesSchema
>;

export const workloadMetricsSchema = contract(
	'WorkloadMetrics',
	z.object({
		intervalSeconds: nonnegativeInteger.meta({
			description: 'Seconds each point covers',
		}),
		series: z.array(containerMetricSeriesSchema),
	})
);

export type WorkloadMetricsDto = z.input<typeof workloadMetricsSchema>;
