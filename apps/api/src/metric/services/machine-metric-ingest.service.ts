/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import type {
	WorkloadMetricSampleDto,
	WorkloadMetricsReport,
} from '../dto/machine-workload-metrics.dto';
import type { WorkloadMetricSample } from '../entities/workload-metric-sample.entity';
import {
	assignedMetricSamples,
	insertMetricSamples,
} from '../queries/workload-metric-sample.query';

@Injectable()
export class MachineMetricIngestService {
	private readonly logger = new Logger(MachineMetricIngestService.name);

	constructor(private readonly entityManager: EntityManager) {}

	async ingest(
		machineId: string,
		report: WorkloadMetricsReport
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const assigned = await assignedMetricSamples(
				manager,
				machineId,
				report.samples
			);
			const skipped = report.samples.length - assigned.length;
			if (skipped > 0) {
				this.logger.debug(
					`Skipped ${skipped} metric samples of workloads not assigned to machine ${machineId}`
				);
			}
			const now = await databaseNow(manager);
			await insertMetricSamples(
				manager,
				assigned.flatMap((sample) => toSampleRows(sample, now))
			);
		});
	}
}

function toSampleRows(
	sample: WorkloadMetricSampleDto,
	now: Date
): Omit<WorkloadMetricSample, 'id'>[] {
	const sampledAt = new Date(
		Math.min(Date.parse(sample.sampledAt), now.getTime())
	);
	return sample.containers.map(({ name, ...counters }) => ({
		workloadId: sample.workloadId,
		container: name,
		sampledAt,
		...counters,
	}));
}
