/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const WorkloadEvents = {
	ARCHIVED: 'workload.archived',
	STATE_UPDATED: 'workload.state.updated',
	DESIRED_STATE_UPDATED: 'workload.desired-state.updated',
	CREATED: 'workload.created',
	STARTED: 'workload.started',
	STOPPED: 'workload.stopped',
	DESTROYED: 'workload.destroyed',
	CAPACITY_RELEASED: 'workload.capacity.released',
	MACHINE_UPDATED: 'workload.machine.updated',
	BACKUP_COMPLETED: 'workload.backup.completed',
	FORKING_SYNC: 'workload.forking.sync',
} as const;
