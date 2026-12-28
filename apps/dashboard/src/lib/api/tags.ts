/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { deleteTag, listTags, type Tag } from '@snapflow/api-client';
import {
	createTagMutation,
	listServicesQueryKey,
	listTagsQueryKey,
	updateTagMutation,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions, queryOptions } from '@tanstack/svelte-query';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { PROJECT_LIST_KEYS } from '#lib/api/projects.ts';

const TAGGED_LIST_KEYS = [
	listTagsQueryKey(),
	...PROJECT_LIST_KEYS,
	listServicesQueryKey(),
];

export function tagsQueryOptions() {
	return queryOptions({
		queryKey: listTagsQueryKey(),
		queryFn: async ({ signal }) => (await listTags({ signal })).data,
	});
}

export function createTagMutationOptions() {
	return mutationOptions({
		...createTagMutation(),
		meta: {
			invalidates: [listTagsQueryKey()],
			failure: 'Failed to create tag',
		},
	});
}

export function updateTagMutationOptions() {
	return mutationOptions({
		...updateTagMutation(),
		meta: {
			invalidates: TAGGED_LIST_KEYS,
			success: 'Tag updated',
			failure: 'Failed to update tag',
		},
	});
}

export function deleteTagMutationOptions() {
	return appMutationOptions({
		mutationFn: async (tag: Tag) => {
			await deleteTag({ path: { tagId: tag.id } });
			return tag;
		},
		meta: {
			invalidates: TAGGED_LIST_KEYS,
			success: (tag) => `Deleted ${tag.name}`,
			failure: 'Failed to delete tag',
		},
	});
}
