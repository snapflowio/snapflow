/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AdminListEarningsReductionsData,
	adminReduceHostEarnings,
	type CreateEarningsReduction,
	EarningsReductionReason,
	type EarningsReductionResult,
} from '@snapflow/api-client';
import {
	adminListEarningsReductionsInfiniteOptions,
	adminListOrganizationHostKeysOptions,
} from '@snapflow/api-client/svelte-query';
import { ADMIN_MONEY_KEYS } from '#lib/api/admin/settlement.ts';
import type { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { formatMicroUsd } from '#lib/utils/usd.ts';

const REDUCTION_PAGE_SIZE = 100;

type EarningsReductionFilters = Pick<
	NonNullable<AdminListEarningsReductionsData['query']>,
	'query' | 'statuses' | 'reasons'
>;

function chosen<Value>(values: readonly Value[] | undefined) {
	return values && values.length > 0 ? [...values] : undefined;
}

export function adminEarningsReductionsInfiniteQueryOptions({
	query,
	statuses,
	reasons,
}: EarningsReductionFilters) {
	return adminListEarningsReductionsInfiniteOptions({
		query: {
			limit: REDUCTION_PAGE_SIZE,
			query: query || undefined,
			statuses: chosen(statuses),
			reasons: chosen(reasons),
		},
	});
}

export function adminHostKeysQueryOptions(organizationId: string) {
	return adminListOrganizationHostKeysOptions({ query: { organizationId } });
}

function reductionResultText(
	{ reducedLockedMicroUsd, offsetMicroUsd }: EarningsReductionResult,
	{ reason, amountMicroUsd }: CreateEarningsReduction
): string {
	if (reason !== EarningsReductionReason.SanctionsBlock) {
		return `${formatMicroUsd(reducedLockedMicroUsd)} queued against locked earnings, ${formatMicroUsd(offsetMicroUsd)} carried over`;
	}
	const blocked = `${formatMicroUsd(reducedLockedMicroUsd)} of ${formatMicroUsd(amountMicroUsd)} blocked`;
	return BigInt(reducedLockedMicroUsd) < BigInt(amountMicroUsd)
		? `${blocked}; the rest was no longer locked`
		: blocked;
}

export function reduceHostEarningsMutationOptions(
	submission: IdempotentSubmission
) {
	return appMutationOptions({
		mutationFn: (body: CreateEarningsReduction) =>
			submission.send(
				body,
				async (headers) =>
					(await adminReduceHostEarnings({ body, headers })).data
			),
		meta: {
			success: reductionResultText,
			failure: 'Failed to reduce the earnings',
			invalidates: ADMIN_MONEY_KEYS,
		},
	});
}
