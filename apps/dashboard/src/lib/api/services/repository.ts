/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	getServiceRepositoryFileOptions,
	getServiceRepositoryFileQueryKey,
	getServiceRepositoryTreeOptions,
	getServiceRepositoryTreeQueryKey,
} from '@snapflow/api-client/svelte-query';
import type { QueryClient, QueryKey } from '@tanstack/svelte-query';
import { singleAttemptFetch } from '#lib/api/client/api-client.ts';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';

const READ_ON_REQUEST = {
	retry: false,
	staleTime: Number.POSITIVE_INFINITY,
} as const;

export const REPOSITORY_ROOT = '';

export function repositoryTreeQueryKey(serviceId: string): QueryKey {
	return getServiceRepositoryTreeQueryKey({ path: { serviceId } });
}

export function repositoryDirectoryQueryOptions(
	serviceId: string,
	path: string
) {
	return {
		...getServiceRepositoryTreeOptions({
			path: { serviceId },
			query: { path },
			fetch: singleAttemptFetch,
		}),
		...READ_ON_REQUEST,
	};
}

export function repositoryFileQueryOptions(serviceId: string, path: string) {
	return {
		...getServiceRepositoryFileOptions({
			path: { serviceId },
			query: { path },
			fetch: singleAttemptFetch,
		}),
		...READ_ON_REQUEST,
	};
}

export function refreshRepository(
	client: QueryClient,
	serviceId: string
): Promise<void> {
	client.removeQueries({
		queryKey: operationQueryKey(
			getServiceRepositoryFileQueryKey({
				path: { serviceId },
				query: { path: REPOSITORY_ROOT },
			})
		),
		type: 'inactive',
	});
	return client.invalidateQueries({
		queryKey: repositoryTreeQueryKey(serviceId),
	});
}
