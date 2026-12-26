/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ApiErrorCode,
	getTeamWallet,
	RecoveryStatus,
	type TeamWallet,
	type WalletTransaction,
	WalletTransactionStatus,
} from '@snapflow/api-client';
import {
	getTeamWalletQueryKey,
	getTeamWalletTransactionOptions,
	listTeamWalletTransactionsOptions,
	listTeamWalletTransactionsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions, queryOptions } from '@tanstack/svelte-query';
import { hasErrorCode } from '#lib/api/errors/api-error-details.ts';
import { sdkContext } from '#lib/api/settlement/sdk-context.ts';

const WALLET_REFRESH_MILLISECONDS = 10_000;
const WALLET_TRANSACTION_POLL_MILLISECONDS = 2_000;

async function teamWallets() {
	const { WalletService } = await import('@snapflow/sdk');
	return new WalletService(sdkContext);
}

export const teamWalletQueryKeys = () => [
	getTeamWalletQueryKey(),
	listTeamWalletTransactionsQueryKey(),
];

export function teamWalletQueryOptions() {
	return queryOptions({
		queryKey: getTeamWalletQueryKey(),
		queryFn: async ({ signal }): Promise<TeamWallet | null> => {
			try {
				return (await getTeamWallet({ signal })).data;
			} catch (error) {
				if (hasErrorCode(error, ApiErrorCode.TeamWalletNotFound)) return null;
				throw error;
			}
		},
		refetchInterval: (query) =>
			query.state.data?.recoveryStatus === RecoveryStatus.Pending
				? WALLET_REFRESH_MILLISECONDS
				: false,
	});
}

export function walletTransactionsQueryOptions() {
	return queryOptions({
		...listTeamWalletTransactionsOptions(),
		refetchInterval: WALLET_REFRESH_MILLISECONDS,
	});
}

const SETTLED_WALLET_TRANSACTION_STATUSES: ReadonlySet<WalletTransactionStatus> =
	new Set([WalletTransactionStatus.Succeeded, WalletTransactionStatus.Failed]);

export function isSettledWalletTransaction(
	transaction: Pick<WalletTransaction, 'status'>
): boolean {
	return SETTLED_WALLET_TRANSACTION_STATUSES.has(transaction.status);
}

export function walletTransactionQueryOptions(transactionId: string | null) {
	return queryOptions({
		...getTeamWalletTransactionOptions({
			path: { transactionId: transactionId ?? '' },
		}),
		enabled: transactionId !== null,
		refetchInterval: (query) =>
			query.state.data && isSettledWalletTransaction(query.state.data)
				? false
				: WALLET_TRANSACTION_POLL_MILLISECONDS,
	});
}

export function ensureTeamWalletMutationOptions() {
	return mutationOptions({
		mutationFn: async () => (await teamWallets()).create(),
		meta: {
			failure: 'Failed to create the team wallet',
			invalidates: teamWalletQueryKeys(),
		},
	});
}

export function requestTeamWalletKeyMutationOptions() {
	return mutationOptions({
		mutationFn: async (passkeyId: string | undefined) =>
			(await teamWallets()).requestKey(passkeyId),
		meta: {
			success: 'Key requested. A team admin approves it.',
			failure: 'Failed to request a key on the team wallet',
			invalidates: teamWalletQueryKeys(),
		},
	});
}
