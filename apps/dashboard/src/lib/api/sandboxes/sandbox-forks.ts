/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	getSandboxAncestors,
	getSandboxForks,
	type Sandbox,
} from '@snapflow/api-client';
import { queryOptions } from '@tanstack/svelte-query';
import { collectCursorPages } from '#lib/api/client/cursor-pagination.ts';

const SANDBOX_FORKS_QUERY_SCOPE = 'sandbox-forks';

export const sandboxForksScopeKey = [SANDBOX_FORKS_QUERY_SCOPE] as const;

export function sandboxForksQueryOptions(sandboxId: string) {
	return queryOptions({
		queryKey: [SANDBOX_FORKS_QUERY_SCOPE, sandboxId] as const,
		queryFn: async ({ queryKey: [, sandboxIdOrName], signal }) => {
			const [ancestors, forks] = await Promise.all([
				fetchSandboxAncestors(sandboxIdOrName, signal),
				collectSandboxForks(sandboxIdOrName, signal),
			]);
			return { ancestors, forks };
		},
	});
}

const SANDBOX_FORK_CHILDREN_KEY = 'children';

export function sandboxForkChildrenQueryOptions(sandboxId: string) {
	return queryOptions({
		queryKey: [
			...sandboxForksQueryOptions(sandboxId).queryKey,
			SANDBOX_FORK_CHILDREN_KEY,
		] as const,
		queryFn: ({ signal }) => collectSandboxForks(sandboxId, signal),
	});
}

export function collectSandboxForks(
	sandboxIdOrName: string,
	signal: AbortSignal
): Promise<Sandbox[]> {
	return collectCursorPages(
		async (cursor) =>
			(
				await getSandboxForks({
					path: { sandboxIdOrName },
					query: { cursor },
					signal,
				})
			).data
	);
}

export async function fetchSandboxAncestors(
	sandboxIdOrName: string,
	signal: AbortSignal
): Promise<Sandbox[]> {
	return (await getSandboxAncestors({ path: { sandboxIdOrName }, signal }))
		.data;
}
