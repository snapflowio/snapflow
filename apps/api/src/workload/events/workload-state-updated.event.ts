/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Workload } from '../entities/workload.entity';
import type { WorkloadState } from '../enums/workload-state.enum';
import { WorkloadEvent } from './workload.event';

export class WorkloadStateUpdatedEvent extends WorkloadEvent {
	constructor(
		workload: Workload,
		readonly oldState: WorkloadState,
		readonly newState: WorkloadState
	) {
		super(workload);
	}
}
