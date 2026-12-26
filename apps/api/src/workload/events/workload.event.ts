/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Workload } from '../entities/workload.entity';

type WorkloadEventData = Readonly<
	Pick<
		Workload,
		| 'id'
		| 'organizationId'
		| 'snapshot'
		| 'cpu'
		| 'mem'
		| 'disk'
		| 'gpu'
		| 'volumes'
		| 'createdAt'
	>
>;

export abstract class WorkloadEvent {
	readonly workload: WorkloadEventData;

	constructor(workload: Workload) {
		this.workload = {
			id: workload.id,
			organizationId: workload.organizationId,
			snapshot: workload.snapshot,
			cpu: workload.cpu,
			mem: workload.mem,
			disk: workload.disk,
			gpu: workload.gpu,
			volumes: workload.volumes.map((volume) => ({ ...volume })),
			createdAt: workload.createdAt,
		};
	}
}
