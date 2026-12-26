/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WorkloadTerminationReason } from '@snapflow/schemas/workload/enums/workload-termination-reason.enum';
import type { WorkloadContainerStatus } from '../../../machine/dto/contract/workload-observed-status.dto';
import { ContainerDependencyCondition } from '../../../workload/enums/container-dependency-condition.enum';
import { ContainerHealth } from '../../../workload/enums/container-health.enum';
import { ContainerState } from '../../../workload/enums/container-state.enum';
import type { WorkloadPodSource } from '../../../workload/utils/runtime/workload-runtime-spec.util';

export function hasContainerFailed({
	state,
	termination,
}: WorkloadContainerStatus): boolean {
	return (
		state === ContainerState.EXITED &&
		termination?.reason !== WorkloadTerminationReason.COMPLETED
	);
}

export function healthRequiredContainers({
	spec: { containers },
}: WorkloadPodSource): ReadonlySet<string> {
	if (containers.length === 1) return new Set([containers[0].name]);
	return new Set(
		containers
			.flatMap(({ dependsOn = [] }) => dependsOn)
			.filter(
				({ condition }) => condition === ContainerDependencyCondition.HEALTHY
			)
			.map(({ container }) => container)
	);
}

export function isContainerUnhealthy({
	health,
}: WorkloadContainerStatus): boolean {
	return health === ContainerHealth.UNHEALTHY;
}

export function isContainerUnready(status: WorkloadContainerStatus): boolean {
	return status.state === ContainerState.EXITED
		? hasContainerFailed(status)
		: !status.readyAt;
}

export function containerCondition({
	state,
	health,
	restarts,
	termination,
}: WorkloadContainerStatus): string {
	const details: string[] = [state];
	if (health) details.push(`health check ${health}`);
	if (termination?.exitCode !== undefined) {
		details.push(`exit code ${termination.exitCode}`);
	}
	if (restarts > 0) details.push(`${restarts} restarts`);
	return details.join(', ');
}
