/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Workload } from '../entities/workload.entity';
import type { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadEvent } from './workload.event';

export class WorkloadDesiredStateUpdatedEvent extends WorkloadEvent {
	constructor(
		workload: Workload,
		readonly oldDesiredState: WorkloadDesiredState,
		readonly newDesiredState: WorkloadDesiredState
	) {
		super(workload);
	}
}
