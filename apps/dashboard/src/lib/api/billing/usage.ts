/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ExportBillingUsageData,
	exportBillingUsage,
	type GetBillingProjectUsageData,
	type ListBillingSandboxUsageData,
	type ListBillingUsageData,
	SortDirection,
} from '@snapflow/api-client';
import {
	getBillingProjectUsageOptions,
	getBillingSandboxUsageOptions,
	getBillingStatementOptions,
	listBillingSandboxUsageInfiniteOptions,
	listBillingSandboxUsageOptions,
	listBillingStatementsOptions,
	listBillingUsageInfiniteOptions,
} from '@snapflow/api-client/svelte-query';
import { downloadFetch } from '#lib/api/client/api-client.ts';

type SandboxUsageQuery = NonNullable<ListBillingSandboxUsageData['query']>;

const TOTAL_SORT = 'total' satisfies SandboxUsageQuery['sort'];

export interface TopSandboxUsageFilter {
	from: string;
	limit: number;
}

export function topSandboxUsageQueryOptions({
	from,
	limit,
}: TopSandboxUsageFilter) {
	return listBillingSandboxUsageOptions({
		query: { from, limit, sort: TOTAL_SORT, direction: SortDirection.Desc },
	});
}

export function projectUsageQueryOptions(
	query: GetBillingProjectUsageData['query']
) {
	return getBillingProjectUsageOptions({ query });
}

export function sandboxUsageInfiniteQueryOptions(
	query: ListBillingSandboxUsageData['query']
) {
	return listBillingSandboxUsageInfiniteOptions({ query });
}

export function sandboxUsageSummaryQueryOptions(sandboxId: string) {
	return getBillingSandboxUsageOptions({ path: { sandboxId } });
}

export function usageChargesInfiniteQueryOptions(
	query: ListBillingUsageData['query']
) {
	return listBillingUsageInfiniteOptions({ query });
}

export function billingStatementsQueryOptions() {
	return listBillingStatementsOptions();
}

export function billingStatementQueryOptions(month: string) {
	return getBillingStatementOptions({ path: { month } });
}

export async function fetchBillingUsageExport(
	query: ExportBillingUsageData['query']
): Promise<string> {
	const { data } = await exportBillingUsage({
		query,
		parseAs: 'text',
		fetch: downloadFetch,
	});
	return data;
}
