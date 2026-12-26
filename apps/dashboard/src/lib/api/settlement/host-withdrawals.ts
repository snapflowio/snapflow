/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { listHostWithdrawals } from '@snapflow/api-client';
import {
	getHostEarningsQueryKey,
	listHostWithdrawalsInfiniteOptions,
	withdrawHostEarningsMutation,
} from '@snapflow/api-client/svelte-query';
import {
	CURSOR_PAGE_SIZE,
	collectCursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import type { HostEarningsWindow } from '#lib/api/settlement/host-earnings.ts';

export function hostWithdrawalsInfiniteQueryOptions() {
	return listHostWithdrawalsInfiniteOptions({
		query: { limit: CURSOR_PAGE_SIZE },
	});
}

export function withdrawHostEarningsMutationOptions() {
	return appMutationOptions({
		...withdrawHostEarningsMutation(),
		meta: {
			success: 'Withdrawal started',
			failure: 'Could not start the withdrawal',
			invalidates: [getHostEarningsQueryKey()],
		},
	});
}

export async function fetchHostWithdrawalsIn(window: HostEarningsWindow) {
	return collectCursorPages(
		async (cursor) =>
			(
				await listHostWithdrawals({
					query: { cursor, limit: CURSOR_PAGE_SIZE, ...window },
				})
			).data
	);
}
