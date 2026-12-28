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
import { logContainerName } from '@snapflow/schemas/log/schemas/log-query.schema';
import * as z from 'zod';
import { positiveInteger } from '../../common/dto/fields/number.field';
import { uint64 } from '../../machine/dto/fields/machine-contract.field';
import { WORKLOAD_POD_LIMITS } from '../../workload/constants/workload-pod.constants';
import { MACHINE_METRIC_LIMITS } from '../constants/metric.constants';

export const containerMetricSampleSchema = contract(
	'ContainerMetricSample',
	z.strictObject({
		name: logContainerName,
		cpuUsageMicros: uint64.meta({
			description: 'CPU time the container used since it was created',
		}),
		memoryBytes: uint64.meta({
			description: 'Memory in use, without the inactive page cache',
		}),
		memoryLimitBytes: uint64,
		blockReadBytes: uint64,
		blockWriteBytes: uint64,
		networkRxBytes: uint64,
		networkTxBytes: uint64,
		pids: uint64,
	})
);

export type ContainerMetricSample = z.output<
	typeof containerMetricSampleSchema
>;

export const workloadMetricSampleSchema = contract(
	'WorkloadMetricSample',
	z.strictObject({
		workloadId: z.uuid(),
		assignmentGeneration: positiveInteger,
		sampledAt: offsetDateTime,
		containers: z
			.array(containerMetricSampleSchema)
			.max(WORKLOAD_POD_LIMITS.maximumContainers),
	})
);

export type WorkloadMetricSampleDto = z.output<
	typeof workloadMetricSampleSchema
>;

export const workloadMetricsReportSchema = contract(
	'WorkloadMetricsReport',
	z.strictObject({
		samples: z
			.array(workloadMetricSampleSchema)
			.min(1)
			.max(MACHINE_METRIC_LIMITS.MAXIMUM_SAMPLES_PER_REPORT),
	})
);

export type WorkloadMetricsReport = z.output<
	typeof workloadMetricsReportSchema
>;
