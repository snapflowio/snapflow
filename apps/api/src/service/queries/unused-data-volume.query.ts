/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { consecutiveConvergenceFailures } from '../../machine/queries/workload-convergence-failure.query';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';
import type { Volume } from '../../volume/entities/volume.entity';
import { Workload } from '../../workload/entities/workload.entity';
import { serviceOwner } from '../utils/service-owner.util';

export async function wasDataNeverStarted(
	manager: EntityManager,
	{ serviceId, createdAt }: Volume
): Promise<boolean> {
	if (!serviceId) return false;
	const workloads = await manager.find(
		Workload,
		{ ...serviceOwner(serviceId), createdAt: { $gte: createdAt } },
		{ fields: ['id', 'daemonVersion'] }
	);
	if (workloads.length === 0) return false;
	for (const { id, daemonVersion } of workloads) {
		const refusals = await consecutiveConvergenceFailures(
			manager,
			id,
			JobErrorCode.INSUFFICIENT_CAPACITY
		);
		if (daemonVersion || refusals === 0) return false;
	}
	return true;
}
