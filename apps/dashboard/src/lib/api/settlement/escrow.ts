/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	EscrowDepositStatus,
	type ListEscrowEventsData,
} from '@snapflow/api-client';
import {
	getBillingOverviewQueryKey,
	getEscrowAccountOptions,
	getEscrowAccountQueryKey,
	getEscrowDepositStatusOptions,
	getEscrowPendingChangesQueryKey,
	getHostEscrowBalanceOptions,
	getHostEscrowBalanceQueryKey,
	getVoucherDelegationQueryKey,
	listAutoTopUpsOptions,
	listAutoTopUpsQueryKey,
	listEscrowEventsInfiniteOptions,
	listEscrowEventsInfiniteQueryKey,
	listEscrowEventsOptions,
	listEscrowEventsQueryKey,
	listPaymentChannelsInfiniteQueryKey,
} from '@snapflow/api-client/svelte-query';
import { queryOptions } from '@tanstack/svelte-query';

export const ESCROW_REFRESH_INTERVAL_MILLISECONDS = 15_000;

const DEPOSIT_STATUS_REFRESH_MILLISECONDS = 3_000;

export const ESCROW_DEPOSIT_MUTATION_KEY = ['escrow', 'deposit'] as const;
export const ESCROW_WITHDRAWAL_REQUEST_MUTATION_KEY = [
	'escrow',
	'request-withdrawal',
] as const;
export const ESCROW_WITHDRAWAL_CANCEL_MUTATION_KEY = [
	'escrow',
	'cancel-withdrawal',
] as const;
export const ESCROW_WITHDRAWAL_COMPLETE_MUTATION_KEY = [
	'escrow',
	'complete-withdrawal',
] as const;

export const escrowQueryKeys = () => [
	getEscrowAccountQueryKey(),
	getEscrowPendingChangesQueryKey(),
	getHostEscrowBalanceQueryKey(),
	getVoucherDelegationQueryKey(),
	getBillingOverviewQueryKey(),
	listEscrowEventsInfiniteQueryKey(),
	listEscrowEventsQueryKey(),
	listPaymentChannelsInfiniteQueryKey(),
	listAutoTopUpsQueryKey(),
];

export function escrowAccountQueryOptions() {
	return queryOptions({
		...getEscrowAccountOptions(),
		refetchInterval: ESCROW_REFRESH_INTERVAL_MILLISECONDS,
	});
}

export function hostEscrowBalanceQueryOptions() {
	return queryOptions({
		...getHostEscrowBalanceOptions(),
		refetchInterval: ESCROW_REFRESH_INTERVAL_MILLISECONDS,
	});
}

export function escrowEventsInfiniteQueryOptions(
	query: ListEscrowEventsData['query']
) {
	return listEscrowEventsInfiniteOptions({ query });
}

export function recentEscrowEventsQueryOptions(
	query: ListEscrowEventsData['query']
) {
	return listEscrowEventsOptions({ query });
}

export function autoTopUpsQueryOptions() {
	return queryOptions({
		...listAutoTopUpsOptions(),
		refetchInterval: ESCROW_REFRESH_INTERVAL_MILLISECONDS,
	});
}

export function escrowDepositStatusQueryOptions(transactionHash: string) {
	return queryOptions({
		...getEscrowDepositStatusOptions({ path: { transactionHash } }),
		refetchInterval: (query) =>
			query.state.data?.status === EscrowDepositStatus.Credited
				? false
				: DEPOSIT_STATUS_REFRESH_MILLISECONDS,
	});
}
