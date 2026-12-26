/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	freeMachineDiskSpace,
	JobStatus,
	type LatestMachineDiskCleanup,
	type MachineDiskCleanup,
} from '@snapflow/api-client';
import {
	getMachineDiskCleanupOptions,
	getMachineDiskCleanupQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions, queryOptions } from '@tanstack/svelte-query';

const RUNNING_CLEANUP_REFRESH_MILLISECONDS = 3_000;

export function diskCleanupRunning(
	cleanup: MachineDiskCleanup | null | undefined
): boolean {
	return (
		cleanup?.status === JobStatus.Pending ||
		cleanup?.status === JobStatus.InProgress
	);
}

export function machineDiskCleanupQueryOptions(machineId: string) {
	return queryOptions({
		...getMachineDiskCleanupOptions({ path: { machineId } }),
		refetchInterval: (query) =>
			diskCleanupRunning(query.state.data?.cleanup)
				? RUNNING_CLEANUP_REFRESH_MILLISECONDS
				: false,
	});
}

export function freeMachineDiskSpaceMutationOptions(machineId: string) {
	return mutationOptions({
		mutationFn: async () =>
			(await freeMachineDiskSpace({ path: { machineId } })).data,
		onSuccess: (cleanup, _variables, _result, context) => {
			context.client.setQueryData<LatestMachineDiskCleanup>(
				getMachineDiskCleanupQueryKey({ path: { machineId } }),
				{ cleanup }
			);
		},
		meta: { failure: 'Failed to start the disk cleanup' },
	});
}
