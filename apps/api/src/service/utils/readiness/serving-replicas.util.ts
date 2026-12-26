/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Workload } from '../../../workload/entities/workload.entity';
import type { ServiceRollout } from '../../entities/service-rollout.entity';
import { ServiceRolloutStage } from '../../enums/service-rollout-stage.enum';
import { ServiceRolloutStrategy } from '../../enums/service-rollout-strategy.enum';

export type RolloutProgression = Pick<
	ServiceRollout,
	'stage' | 'strategy' | 'previousWorkloadIds'
>;

type Replica = Pick<Workload, 'id'>;

export function isPreviousReplica(
	rollout: Pick<ServiceRollout, 'previousWorkloadIds'> | null,
	{ id }: Replica
): boolean {
	return rollout?.previousWorkloadIds.includes(id) ?? false;
}

export function servingReplicas<Served extends Replica>(
	replicas: readonly Served[],
	rollout: RolloutProgression | null
): readonly Served[] {
	if (rollout?.strategy !== ServiceRolloutStrategy.ROLLING) return replicas;
	const isPrevious = (replica: Served) => isPreviousReplica(rollout, replica);
	switch (rollout.stage) {
		case ServiceRolloutStage.STARTING:
			return replicas.some(isPrevious) ? replicas.filter(isPrevious) : replicas;
		case ServiceRolloutStage.ROUTED:
			return replicas.filter((replica) => !isPrevious(replica));
		default:
			return replicas;
	}
}

export function routableReplicas<Served extends Replica>(
	replicas: readonly Served[],
	rollout: RolloutProgression | null,
	routedWorkloadIds: ReadonlySet<string>
): readonly Served[] {
	switch (rollout?.stage) {
		case ServiceRolloutStage.STARTING:
			return replicas.filter(
				(replica) =>
					isPreviousReplica(rollout, replica) ||
					routedWorkloadIds.has(replica.id)
			);
		case ServiceRolloutStage.ROUTED:
			return replicas.filter((replica) => !isPreviousReplica(rollout, replica));
		default:
			return replicas;
	}
}
