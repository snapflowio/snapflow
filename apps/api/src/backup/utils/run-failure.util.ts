/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DEPLOYMENT_RUN_FAILED_REASON } from '../../deployment/constants/deployment.constants';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import { Job } from '../../machine-job/entities/job.entity';

export interface RestoreOutcomeNotes {
	unchanged: string;
	failed: string;
}

export function runJob(
	manager: EntityManager,
	{ machineJobId }: Deployment
): Promise<Job | null> {
	return machineJobId
		? manager.findOne(Job, { id: machineJobId })
		: Promise.resolve(null);
}

export function explainFailedRestore(
	deployment: Deployment,
	job: Job | null,
	{ unchanged, failed }: RestoreOutcomeNotes
): void {
	const reason = deployment.errorMessage || DEPLOYMENT_RUN_FAILED_REASON;
	if (reason.includes(unchanged)) return;
	const note = job?.startedAt ? failed : unchanged;
	deployment.errorMessage = `${reason.trimEnd()}\n${note}`;
}
