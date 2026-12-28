/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { WorkloadContainer } from '../../../machine/dto/contract/workload-pod.dto';
import { ContainerDependencyCondition } from '../../../workload/enums/container-dependency-condition.enum';
import type { WorkloadPodSource } from '../../../workload/utils/runtime/workload-runtime-spec.util';
import { DEPLOYMENT_READINESS_TIMEOUT_SECONDS } from '../../constants/service.constants';

function probeAllowanceSeconds({ workload }: WorkloadContainer): number {
	const { readiness, health } = workload ?? {};
	const healthSeconds = health
		? (health.startPeriodSeconds ?? 0) +
			(health.retries + 1) * (health.intervalSeconds + health.timeoutSeconds)
		: 0;
	return Math.max(readiness?.startGraceSeconds ?? 0, healthSeconds);
}

export function readinessTimeoutSeconds({ spec }: WorkloadPodSource): number {
	const containers = new Map(
		spec.containers.map((container) => [container.name, container])
	);
	const startSeconds = new Map<string, number>();

	function secondsUntilStart(container: WorkloadContainer): number {
		const known = startSeconds.get(container.name);
		if (known !== undefined) return known;
		startSeconds.set(container.name, 0);
		const seconds = Math.max(
			0,
			...(container.dependsOn ?? []).map(({ container: name, condition }) => {
				const dependency = containers.get(name);
				if (!dependency) return 0;
				return (
					secondsUntilStart(dependency) +
					dependencySeconds(dependency, condition)
				);
			})
		);
		startSeconds.set(container.name, seconds);
		return seconds;
	}

	return Math.max(
		DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
		...spec.containers.map(
			(container) =>
				secondsUntilStart(container) + probeAllowanceSeconds(container)
		)
	);
}

function dependencySeconds(
	dependency: WorkloadContainer,
	condition: ContainerDependencyCondition
): number {
	switch (condition) {
		case ContainerDependencyCondition.STARTED:
			return 0;
		case ContainerDependencyCondition.HEALTHY:
			return probeAllowanceSeconds(dependency);
		case ContainerDependencyCondition.COMPLETED_SUCCESSFULLY:
			return Math.max(
				DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
				probeAllowanceSeconds(dependency)
			);
	}
}
