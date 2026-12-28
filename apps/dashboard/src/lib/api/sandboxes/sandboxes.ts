/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ListSandboxesData,
	type QuoteRequest,
	quoteSandbox,
} from '@snapflow/api-client';
import {
	getSandboxMetricsOptions,
	getSandboxOptions,
	getSandboxPriceOptions,
	listSandboxesOptions,
	listSandboxesQueryKey,
} from '@snapflow/api-client/svelte-query';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { METRIC_SAMPLE_INTERVAL_SECONDS } from '@snapflow/schemas/metric/constants/metric.constants';
import type { MetricQuery } from '@snapflow/schemas/metric/schemas/metric-query.schema';
import {
	keepPreviousData,
	type QueryKey,
	queryOptions,
} from '@tanstack/svelte-query';
import { ENVIRONMENT_LISTS_QUERY_KEY } from '#lib/api/environments.ts';
import {
	PROJECT_DETAIL_QUERY_KEY,
	PROJECT_LIST_KEYS,
} from '#lib/api/projects.ts';
import { sandboxForksQueryOptions } from '#lib/api/sandboxes/sandbox-forks.ts';

const SANDBOX_REFRESH_INTERVAL_MILLISECONDS = 15_000;
const SANDBOX_QUOTE_QUERY_SCOPE = 'sandbox-quote';
const SANDBOX_PRICE_REFRESH_INTERVAL_MILLISECONDS = 60_000;

export const SANDBOX_LIST_KEYS: readonly QueryKey[] = [
	listSandboxesQueryKey(),
	ENVIRONMENT_LISTS_QUERY_KEY,
	PROJECT_DETAIL_QUERY_KEY,
	...PROJECT_LIST_KEYS,
];

export function sandboxQueryOptions(sandboxId: string) {
	return queryOptions({
		...getSandboxOptions({
			path: { sandboxIdOrName: sandboxId },
			query: { verbose: true },
		}),
		refetchInterval: SANDBOX_REFRESH_INTERVAL_MILLISECONDS,
	});
}

export function sandboxChangeQueryKeys(sandboxId: string): readonly QueryKey[] {
	return [
		sandboxQueryOptions(sandboxId).queryKey,
		...SANDBOX_LIST_KEYS,
		sandboxForksQueryOptions(sandboxId).queryKey,
		sandboxPriceQueryOptions(sandboxId).queryKey,
	];
}

export function sandboxPriceQueryOptions(sandboxId: string) {
	return queryOptions({
		...getSandboxPriceOptions({ path: { sandboxIdOrName: sandboxId } }),
		refetchInterval: SANDBOX_PRICE_REFRESH_INTERVAL_MILLISECONDS,
		retry: false,
	});
}

export function sandboxMetricsQueryOptions(
	sandboxId: string,
	query: MetricQuery
) {
	return {
		...getSandboxMetricsOptions({
			path: { sandboxIdOrName: sandboxId },
			query,
		}),
		placeholderData: keepPreviousData,
		refetchInterval: METRIC_SAMPLE_INTERVAL_SECONDS * MILLISECONDS_PER_SECOND,
	};
}

export function sandboxListQueryOptions(
	query: NonNullable<ListSandboxesData['query']>
) {
	return queryOptions({
		...listSandboxesOptions({ query }),
		placeholderData: keepPreviousData,
		refetchInterval: SANDBOX_REFRESH_INTERVAL_MILLISECONDS,
	});
}

export function sandboxQuoteQueryOptions(request: QuoteRequest | null) {
	return queryOptions({
		queryKey: [SANDBOX_QUOTE_QUERY_SCOPE, request] as const,
		queryFn: async ({ queryKey: [, body], signal }) => {
			if (!body) throw new Error('Sandbox quote request is not ready');
			return (await quoteSandbox({ body, signal })).data;
		},
		enabled: Boolean(request),
		retry: false,
	});
}
