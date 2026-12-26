/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import type { Job } from '../../machine-job/entities/job.entity';

export async function recordJob(
	manager: EntityManager,
	deployment: Deployment,
	job: Job
): Promise<void> {
	deployment.machineId = job.machineId;
	deployment.machineJobId = job.id;
	deployment.description = jobObjectKey(job) ?? deployment.description;
	await manager.flush();
}

export function jobObjectKey({ payload }: Job): string | null {
	return (
		payload?.execToObject?.upload.objectKey ??
		payload?.archiveToObject?.upload.objectKey ??
		payload?.execFromObject?.object.objectKey ??
		payload?.extractFromObject?.object.objectKey ??
		null
	);
}
