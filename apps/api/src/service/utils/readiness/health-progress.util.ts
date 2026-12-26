/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { WorkloadContainerStatus } from '../../../machine/dto/contract/workload-observed-status.dto';
import type { WorkloadContainer } from '../../../machine/dto/contract/workload-pod.dto';
import type { WorkloadPodSource } from '../../../workload/utils/runtime/workload-runtime-spec.util';
import {
	HEALTH_CHECK_PROGRESS_MILLISECONDS,
	SERVICE_ROLLOUT_LOG,
} from '../../constants/service.constants';

type ReadinessProbe = NonNullable<
	NonNullable<WorkloadContainer['workload']>['readiness']
>['probe'];

type LogLines = (lines: readonly string[]) => Promise<void>;

function probeLabel(probe: ReadinessProbe): string {
	switch (probe.kind) {
		case 'http':
			return probe.expectStatus === undefined
				? `HTTP GET on port ${probe.port}${probe.path}, any answer below 500`
				: `HTTP GET on port ${probe.port}${probe.path}, expecting ${probe.expectStatus}`;
		case 'tcp':
			return `TCP connection to port ${probe.port}`;
		case 'exec':
			return `command ${probe.command.join(' ')}`;
		case 'log':
			return `log line matching ${probe.pattern}`;
	}
}

function elapsedSeconds(since: number): number {
	return Math.round((Date.now() - since) / MILLISECONDS_PER_SECOND);
}

export class HealthCheckProgress {
	private readonly startedAt = Date.now();
	private readonly passed = new Set<string>();
	private reportedAt = this.startedAt;

	constructor(
		private readonly pod: WorkloadPodSource,
		private readonly log: LogLines
	) {}

	start(): Promise<void> {
		return this.log(
			this.pod.spec.containers.map(({ name, workload }) => {
				const probe = workload?.readiness?.probe;
				return probe
					? SERVICE_ROLLOUT_LOG.waitingHealthCheck(name, probeLabel(probe))
					: SERVICE_ROLLOUT_LOG.noHealthCheck(name);
			})
		);
	}

	async observe(statuses: readonly WorkloadContainerStatus[]): Promise<void> {
		const probed = this.pod.spec.containers
			.filter(({ workload }) => workload?.readiness)
			.map(({ name }) => name);
		const pending = new Set(
			statuses.filter(({ readyAt }) => !readyAt).map(({ name }) => name)
		);
		const reported = new Set(statuses.map(({ name }) => name));
		const passedNow = probed.filter(
			(name) =>
				reported.has(name) && !pending.has(name) && !this.passed.has(name)
		);
		const lines = passedNow.map((name) => {
			this.passed.add(name);
			return SERVICE_ROLLOUT_LOG.healthCheckPassed(
				name,
				elapsedSeconds(this.startedAt)
			);
		});
		const waiting = probed.filter((name) => !this.passed.has(name));
		if (
			waiting.length > 0 &&
			Date.now() - this.reportedAt >= HEALTH_CHECK_PROGRESS_MILLISECONDS
		) {
			this.reportedAt = Date.now();
			lines.push(
				SERVICE_ROLLOUT_LOG.stillWaitingHealthCheck(
					waiting,
					elapsedSeconds(this.startedAt)
				)
			);
		}
		if (lines.length > 0) await this.log(lines);
	}
}
