/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	WORKLOAD_BILLING_HOLD,
	WORKLOAD_CAPACITY_HOLD,
	type WorkloadHoldMap,
	WorkloadResourceHold,
} from '../constants/workload-resource-hold.constants';
import type { Workload } from '../entities/workload.entity';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadState } from '../enums/workload-state.enum';

export type WorkloadHoldFields = Pick<Workload, 'state' | 'desiredState'>;

export interface WorkloadHeldResources {
	compute: boolean;
	disk: boolean;
}

export interface WorkloadHoldSql {
	sql: string;
	bindings: unknown[];
}

class WorkloadHoldPolicy {
	private readonly computeStates: readonly WorkloadState[];
	private readonly conditionalStates: readonly WorkloadState[];
	private readonly diskStates: readonly WorkloadState[];

	constructor(private readonly holds: WorkloadHoldMap) {
		this.computeStates = this.statesHolding(WorkloadResourceHold.COMPUTE);
		this.conditionalStates = this.statesHolding(
			WorkloadResourceHold.COMPUTE_WHEN_STARTED
		);
		this.diskStates = this.statesHolding(
			WorkloadResourceHold.COMPUTE,
			WorkloadResourceHold.COMPUTE_WHEN_STARTED,
			WorkloadResourceHold.DISK
		);
	}

	held(workload: WorkloadHoldFields): WorkloadHeldResources {
		if (workload.desiredState === WorkloadDesiredState.DESTROYED) {
			return { compute: false, disk: false };
		}
		switch (this.holds[workload.state]) {
			case WorkloadResourceHold.COMPUTE:
				return { compute: true, disk: true };
			case WorkloadResourceHold.COMPUTE_WHEN_STARTED:
				return {
					compute: workload.desiredState === WorkloadDesiredState.STARTED,
					disk: true,
				};
			case WorkloadResourceHold.DISK:
				return { compute: false, disk: true };
			case WorkloadResourceHold.NONE:
				return { compute: false, disk: false };
		}
	}

	holdsCompute(workload: WorkloadHoldFields): boolean {
		return this.held(workload).compute;
	}

	computeSql(alias: string): WorkloadHoldSql {
		return {
			sql: `((${alias}.state = ANY(ARRAY[?]::workload_state_enum[]) AND ${alias}."desiredState" <> ?) OR (${alias}.state = ANY(ARRAY[?]::workload_state_enum[]) AND ${alias}."desiredState" = ?))`,
			bindings: [
				this.computeStates,
				WorkloadDesiredState.DESTROYED,
				this.conditionalStates,
				WorkloadDesiredState.STARTED,
			],
		};
	}

	diskSql(alias: string): WorkloadHoldSql {
		return {
			sql: `(${alias}.state = ANY(ARRAY[?]::workload_state_enum[]) AND ${alias}."desiredState" <> ?)`,
			bindings: [this.diskStates, WorkloadDesiredState.DESTROYED],
		};
	}

	private statesHolding(
		...holds: readonly WorkloadResourceHold[]
	): readonly WorkloadState[] {
		return Object.values(WorkloadState).filter((state) =>
			holds.includes(this.holds[state])
		);
	}
}

export const CAPACITY_HOLD = new WorkloadHoldPolicy(WORKLOAD_CAPACITY_HOLD);

export const BILLING_HOLD = new WorkloadHoldPolicy(WORKLOAD_BILLING_HOLD);
