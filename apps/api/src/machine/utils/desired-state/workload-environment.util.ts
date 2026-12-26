/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { servingReplicas } from '../../../service/utils/readiness/serving-replicas.util';
import type { WorkloadEnvironment } from '../../dto/contract/workload-desired-state.dto';
import type { EnvironmentWorkload } from '../../queries/machine-environment.query';

function nameHolders(
	replicas: readonly EnvironmentWorkload[]
): readonly EnvironmentWorkload[] {
	const started = replicas.filter((replica) => replica.started);
	const serving = servingReplicas(started, replicas[0]?.rollout ?? null);
	const ready = serving.filter((replica) => replica.ready);
	return (
		[ready, serving, started].find((holders) => holders.length > 0) ?? replicas
	);
}

export function workloadEnvironments(
	workloads: readonly EnvironmentWorkload[]
): WorkloadEnvironment[] {
	const named = new Set(
		[...Map.groupBy(workloads, ({ appName }) => appName).values()]
			.flatMap(nameHolders)
			.map(({ id }) => id)
	);
	const environments = Map.groupBy(
		workloads,
		({ environmentId }) => environmentId
	);
	return [...environments].map(([id, members]) => ({
		id,
		members: members.map(({ id: workloadId, appName }) => ({
			workloadId,
			names: named.has(workloadId) ? [appName] : [],
		})),
	}));
}
