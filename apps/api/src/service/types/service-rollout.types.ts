/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Volume } from '../../volume/entities/volume.entity';
import type { Workload } from '../../workload/entities/workload.entity';
import type { Service } from '../entities/service.entity';
import type { ServiceRollout } from '../entities/service-rollout.entity';
import type { ServiceRelease } from '../schemas/service-release.schema';
import type { DataMove } from '../services/data/service-data-volume.service';
import type { ServicePlacement } from '../services/relocation/service-placement.service';
import type { ServiceReplicaPlan } from '../services/runtime/service-replica.service';

export interface RolloutRun {
	deploymentId: string | null;
	signal: AbortSignal;
	interruption: AbortSignal;
	log(lines: readonly string[]): Promise<void>;
}

export interface RolloutTarget {
	service: Service;
	release: ServiceRelease;
	placement: ServicePlacement;
	plan: ServiceReplicaPlan;
	dataVolume: Volume | null;
	dataVolumeCreated: boolean;
	dataMove: DataMove | null;
	replicas: number;
	run: RolloutRun;
}

export interface Rollout extends RolloutTarget {
	record: ServiceRollout;
	previous: readonly Workload[];
	created: readonly Workload[];
}
