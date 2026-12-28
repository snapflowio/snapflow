/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { WorkloadStopRequest } from '../dto/stop-workload-query.dto';
import { WorkloadStopCause } from '../enums/workload-stop-cause.enum';

export const GRACEFUL_STOP: WorkloadStopRequest = { force: false };

export const FORCED_STOP: WorkloadStopRequest = { force: true };

export const STOP_CAUSE_REASON: Readonly<Record<WorkloadStopCause, string>> = {
	[WorkloadStopCause.PRICE_ABOVE_MAXIMUM]:
		'It was stopped because the new price of its machine is above your maximum price. Raise the maximum or choose another machine, then start it again.',
	[WorkloadStopCause.HOST_TERMS]:
		'It was stopped because the new terms of its machine no longer allow its size. Its disk is kept. Choose another machine or a smaller size, then start it again.',
	[WorkloadStopCause.PREEMPTED]:
		'It was stopped because an on-demand workload needed the idle capacity it ran on. Start it again when there is idle capacity. A service with the automatic target starts again by itself.',
	[WorkloadStopCause.HOST_STOPPED_GPU]:
		'It was stopped because the host stopped renting out the GPU it ran on. Start it again on another machine. A service with the automatic target starts again by itself.',
	[WorkloadStopCause.MACHINE_HELD]:
		'It was stopped because Snapflow had to take its machine out of service. A service with the automatic target starts again on another machine by itself. If the machine returns to service, it starts again there.',
};
