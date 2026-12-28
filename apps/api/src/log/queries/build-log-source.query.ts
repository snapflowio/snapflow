/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { Job } from '../../machine-job/entities/job.entity';
import { JobType } from '../../machine-job/enums/job-type.enum';
import type { LogSource } from '../types/log-source.types';

export async function latestBuildLogSource(
	manager: EntityManager,
	buildReference: string
): Promise<LogSource | null> {
	const job = await manager.findOne(
		Job,
		{ type: JobType.BUILD_IMAGE, resourceId: buildReference },
		{ orderBy: { createdAt: 'desc' }, fields: ['id'] }
	);
	return job ? { kind: LogSourceKind.BUILD, id: job.id } : null;
}
