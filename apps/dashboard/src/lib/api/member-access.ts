/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getMemberAccess } from '@snapflow/api-client';
import {
	getMemberAccessQueryKey,
	replaceMemberAccessMutation,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions, queryOptions } from '@tanstack/svelte-query';

export function memberAccessQueryOptions(memberId: string) {
	return queryOptions({
		queryKey: getMemberAccessQueryKey({ path: { memberId } }),
		queryFn: async ({ signal }) =>
			(await getMemberAccess({ path: { memberId }, signal })).data,
	});
}

export function replaceMemberAccessMutationOptions() {
	return mutationOptions({
		...replaceMemberAccessMutation(),
		onSuccess: (_access, { path }, _result, context) =>
			context.client.invalidateQueries({
				queryKey: memberAccessQueryOptions(path.memberId).queryKey,
			}),
		meta: {
			success: 'Project access saved',
			failure: 'Failed to save project access',
		},
	});
}
