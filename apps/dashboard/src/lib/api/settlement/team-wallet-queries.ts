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
} from '@snapflow/api-client';
import { client } from '@snapflow/api-client/client.gen';
import {
	getTeamWalletQueryKey,
	listTeamWalletTransactionsOptions,
	listTeamWalletTransactionsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions, queryOptions } from '@tanstack/svelte-query';
import { hasErrorCode } from '#lib/api/errors/api-error-details.ts';

const WALLET_REFRESH_MILLISECONDS = 10_000;

async function teamWallets() {
	const { WalletService } = await import('@snapflow/sdk');
	return new WalletService(client);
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
