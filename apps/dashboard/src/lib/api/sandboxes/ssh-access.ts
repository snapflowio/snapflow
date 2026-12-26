/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createSshAccessMutation,
	listSshAccessOptions,
	revokeSshAccessGrantMutation,
	revokeSshAccessMutation,
} from '@snapflow/api-client/svelte-query';
import {
	mutationOptions,
	type QueryKey,
	queryOptions,
} from '@tanstack/svelte-query';

const SSH_ACCESS_REFRESH_INTERVAL_MILLISECONDS = 60_000;

export function sshAccessGrantsQueryOptions(sandboxId: string) {
	return queryOptions({
		...listSshAccessOptions({ path: { sandboxIdOrName: sandboxId } }),
		refetchInterval: SSH_ACCESS_REFRESH_INTERVAL_MILLISECONDS,
	});
}

export function sshAccessChangeQueryKeys(
	sandboxId: string
): readonly QueryKey[] {
	return [sshAccessGrantsQueryOptions(sandboxId).queryKey];
}

export function createSshAccessMutationOptions(sandboxId: string) {
	return mutationOptions({
		...createSshAccessMutation(),
		meta: {
			failure: 'Failed to create SSH access',
			success: 'Temporary SSH access created',
			invalidates: sshAccessChangeQueryKeys(sandboxId),
		},
	});
}

export function revokeSshAccessMutationOptions(sandboxId: string) {
	return mutationOptions({
		...revokeSshAccessMutation(),
		meta: {
			failure: 'Failed to revoke SSH access',
			success: 'SSH access revoked',
			invalidates: sshAccessChangeQueryKeys(sandboxId),
		},
	});
}

export function revokeSshAccessGrantMutationOptions(sandboxId: string) {
	return mutationOptions({
		...revokeSshAccessGrantMutation(),
		meta: {
			failure: 'Failed to revoke SSH access',
			success: 'SSH access revoked',
			invalidates: sshAccessChangeQueryKeys(sandboxId),
		},
	});
}
