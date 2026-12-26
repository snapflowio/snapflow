/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import type { ServiceReplicaReference } from '#lib/api/services/runtime.ts';
import type { WorkloadAccess } from '#lib/api/workloads/access.ts';
import type { WorkloadSystemSessionArgs } from '#lib/features/workloads/state/workload-system-session.svelte.ts';
import type { ServicePage } from '../navigation/service-routes.ts';

const NOT_RUNNING_MESSAGE = 'This service is not running.';

export function serviceSessionArgs(
	page: ServicePage,
	replica: ServiceReplicaReference | null,
	open: (replica: ServiceReplicaReference) => Promise<WorkloadAccess>
): WorkloadSystemSessionArgs {
	return {
		enabled: replica !== null,
		scope: [page, replica?.workloadId ?? null, replica?.container ?? null],
		open: async () => {
			if (!replica) throw new SnapflowError(NOT_RUNNING_MESSAGE);
			return open(replica);
		},
	};
}
