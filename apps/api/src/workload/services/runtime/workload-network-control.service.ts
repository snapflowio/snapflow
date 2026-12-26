/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { Workload } from '../../entities/workload.entity';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadRepository } from '../../repositories/workload.repository';
import type { WorkloadNetworkThrottle } from '../../types/workload-network-throttle.types';
import { STARTED_RUNTIME_INTENT } from '../../utils/runtime/workload-runtime-intent.util';
import { WorkloadRuntimeSpecService } from './workload-runtime-spec.service';

export type WorkloadAbuseControls = Partial<
	Pick<
		Workload,
		| 'networkThrottleBandwidthBps'
		| 'networkThrottleConnectionsPerSecond'
		| 'abuseEgressBlock'
		| 'abuseHold'
	>
>;

export const RELEASED_ABUSE_CONTROLS = {
	networkThrottleBandwidthBps: null,
	networkThrottleConnectionsPerSecond: null,
	abuseEgressBlock: false,
	abuseHold: false,
} as const satisfies WorkloadAbuseControls;

export function throttleControls(
	throttle: WorkloadNetworkThrottle
): WorkloadAbuseControls {
	return {
		networkThrottleBandwidthBps: throttle.bandwidthBps,
		networkThrottleConnectionsPerSecond: throttle.connectionsPerSecond,
	};
}

@Injectable()
export class WorkloadNetworkControlService {
	constructor(
		private readonly workloadRepository: WorkloadRepository,
		private readonly runtimeSpecs: WorkloadRuntimeSpecService
	) {}

	applyAbuseControls(
		workloadId: string,
		controls: WorkloadAbuseControls
	): Promise<Workload> {
		return this.applyNetworkUpdate(workloadId, controls);
	}

	applyEgressTierRate(
		workloadId: string,
		egressTierBandwidthBps: number | null
	): Promise<Workload> {
		return this.applyNetworkUpdate(workloadId, { egressTierBandwidthBps });
	}

	private async applyNetworkUpdate(
		workloadId: string,
		updateData: WorkloadAbuseControls | Pick<Workload, 'egressTierBandwidthBps'>
	): Promise<Workload> {
		const stored = await this.workloadRepository.updateWhere(workloadId, {
			updateData,
			whereCondition: { state: { $ne: WorkloadState.DESTROYED } },
		});
		return this.converge(stored);
	}

	async converge(workload: Workload): Promise<Workload> {
		if (workload.state !== WorkloadState.STARTED || workload.pending) {
			return workload;
		}
		if (await this.runtimeSpecs.deliversNetworkPolicy(workload)) {
			return workload;
		}
		return this.workloadRepository.updateWhere(workload.id, {
			updateData: {},
			whereCondition: {
				state: WorkloadState.STARTED,
				pending: false,
				specGeneration: workload.specGeneration,
			},
			runtimeIntent: STARTED_RUNTIME_INTENT,
		});
	}
}
