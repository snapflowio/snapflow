/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostEarningsWithdrawal } from '@snapflow/api-client';
import { createInfiniteQuery } from '@tanstack/svelte-query';
import {
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import { getPublicConfig } from '#lib/api/public-config.ts';
import { HOST_EARNINGS_REFRESH_INTERVAL_MILLISECONDS } from '#lib/api/settlement/host-earnings.ts';
import { hostWithdrawalsInfiniteQueryOptions } from '#lib/api/settlement/host-withdrawals.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import {
	explorerTransactionUrl,
	openExplorer,
} from '#lib/features/wallet/lib/explorer.ts';
import ArrowUpRight from '~icons/keyline-icons/arrow-up-right-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';

const TRANSACTION_HASH_LABEL = 'transaction hash';

export class PayoutHistory {
	readonly #chainId = getPublicConfig().settlement.chainId;
	readonly query = createInfiniteQuery(() => ({
		...hostWithdrawalsInfiniteQueryOptions(),
		refetchInterval: HOST_EARNINGS_REFRESH_INTERVAL_MILLISECONDS,
		...cursorPages,
	}));
	readonly withdrawals: HostEarningsWithdrawal[] = $derived(
		cursorPageItems(this.query.data)
	);
	readonly #byId = $derived(
		new Map(this.withdrawals.map((withdrawal) => [withdrawal.id, withdrawal]))
	);

	rowActions = (withdrawal: HostEarningsWithdrawal): ResourceRowAction[] => {
		const hash = withdrawal.transactionHash;
		const url = explorerTransactionUrl(this.#chainId, hash);
		return [
			{
				icon: ArrowUpRight,
				label: 'View transaction',
				onSelect: () => {
					if (url) openExplorer(url);
				},
				visible: url !== null,
			},
			{
				icon: Copy,
				label: 'Copy transaction hash',
				onSelect: () => void copyWithToast(hash, TRANSACTION_HASH_LABEL),
			},
		];
	};

	actionsFor = (rowId: string | null): ResourceRowAction[] => {
		const withdrawal = rowId ? this.#byId.get(rowId) : undefined;
		return withdrawal ? this.rowActions(withdrawal) : [];
	};
}
