/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, Logger } from '@nestjs/common';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import {
	logQuerySchema,
	type ServiceLogQuery,
} from '@snapflow/schemas/log/schemas/log-query.schema';
import type { MetricQuery } from '@snapflow/schemas/metric/schemas/metric-query.schema';
import { errorMessage } from '../../../common/utils/error/error.util';
import type { LogLinesDto } from '../../../log/dto/log-line.dto';
import { LogReaderService } from '../../../log/services/log-reader.service';
import type { WorkloadMetricsDto } from '../../../metric/dto/workload-metrics.dto';
import { MetricReaderService } from '../../../metric/services/metric-reader.service';
import { WorkloadContainerService } from '../../../workload/services/runtime/workload-container.service';
import {
	SERVICE_FAILED_OUTPUT_LINES,
	SERVICE_ROLLOUT_LOG,
} from '../../constants/service.constants';
import {
	containerCondition,
	isContainerUnready,
} from '../../utils/readiness/container-readiness.util';
import { ServiceWorkloadService } from './service-workload.service';

@Injectable()
export class ServiceTelemetryService {
	private readonly logger = new Logger(ServiceTelemetryService.name);

	constructor(
		private readonly workloads: ServiceWorkloadService,
		private readonly containers: WorkloadContainerService,
		private readonly logs: LogReaderService,
		private readonly metrics: MetricReaderService
	) {}

	readLogs(serviceId: string, query: ServiceLogQuery): Promise<LogLinesDto> {
		return this.logs.readService(serviceId, query);
	}

	async failedOutput(workloadIds: readonly string[]): Promise<string[]> {
		const unready = (await this.workloads.byIds(workloadIds)).find(
			({ workloadReady }) => !workloadReady
		);
		if (!unready) return [];
		try {
			return await this.unreadyOutput(unready.id);
		} catch (error) {
			this.logger.warn(
				`Could not read the logs of failed workload ${unready.id}: ${errorMessage(error)}`
			);
			return [];
		}
	}

	private async unreadyOutput(workloadId: string): Promise<string[]> {
		const statuses =
			(await this.containers.statuses([workloadId])).get(workloadId) ?? [];
		const unready =
			statuses.length > 1 ? statuses.filter(isContainerUnready) : [];
		if (unready.length === 0) {
			const lines = await this.lastLines(
				workloadId,
				SERVICE_FAILED_OUTPUT_LINES
			);
			return lines.length > 0
				? [SERVICE_ROLLOUT_LOG.failedOutput, ...lines]
				: [SERVICE_ROLLOUT_LOG.noFailedOutput];
		}
		const tail = Math.ceil(SERVICE_FAILED_OUTPUT_LINES / unready.length);
		const outputs = await Promise.all(
			unready.map(async (status) => {
				const lines = await this.lastLines(workloadId, tail, status.name);
				return [
					SERVICE_ROLLOUT_LOG.containerNotReady(
						status.name,
						containerCondition(status)
					),
					...(lines.length > 0
						? lines
						: [SERVICE_ROLLOUT_LOG.noContainerOutput]),
				];
			})
		);
		return outputs.flat();
	}

	private async lastLines(
		workloadId: string,
		tail: number,
		container?: string
	): Promise<string[]> {
		const output = await this.logs.read(
			{ kind: LogSourceKind.WORKLOAD, id: workloadId },
			logQuerySchema.parse({ tail, container })
		);
		return output.lines.map(({ text }) => text);
	}

	async readMetrics(
		serviceId: string,
		query: MetricQuery
	): Promise<WorkloadMetricsDto> {
		return this.metrics.read(await this.workloads.live(serviceId), query);
	}
}
