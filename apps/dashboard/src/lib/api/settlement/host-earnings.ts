/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { listHostPostings, listHostReductions } from '@snapflow/api-client';
import {
	getHostDailyEarningsOptions,
	getHostEarningsOptions,
	listHostMachineEarningsOptions,
	listHostOffsetsInfiniteOptions,
	listHostPostingsInfiniteOptions,
	listHostReductionsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { queryOptions } from '@tanstack/svelte-query';
import {
	allPagesOptions,
	CURSOR_PAGE_SIZE,
	collectCursorPages,
} from '#lib/api/client/cursor-pagination.ts';

export const HOST_EARNINGS_REFRESH_INTERVAL_MILLISECONDS = 30_000;
export interface HostEarningsWindow {
	from: string;
	to: string;
}

export function hostEarningsQueryOptions() {
	return queryOptions({
		...getHostEarningsOptions(),
		refetchInterval: HOST_EARNINGS_REFRESH_INTERVAL_MILLISECONDS,
	});
}

export function hostDailyEarningsQueryOptions(days: number) {
	return getHostDailyEarningsOptions({ query: { days } });
}

export function hostPostingsInfiniteQueryOptions(machineId?: string) {
	return listHostPostingsInfiniteOptions({
		query: { limit: CURSOR_PAGE_SIZE, machineId },
	});
}

export function hostMachineEarningsQueryOptions() {
	return queryOptions({
		...listHostMachineEarningsOptions(),
		select: ({ items }) => items,
	});
}

export function hostReductionsQueryOptions(from?: string) {
	return allPagesOptions(
		listHostReductionsQueryKey({ query: { from } }),
		async (cursor, signal) =>
			(
				await listHostReductions({
					query: { cursor, limit: CURSOR_PAGE_SIZE, from },
					signal,
				})
			).data
	);
}

export function hostOffsetsInfiniteQueryOptions() {
	return listHostOffsetsInfiniteOptions({
		query: { limit: CURSOR_PAGE_SIZE },
	});
}

export async function fetchHostPostingsIn(window: HostEarningsWindow) {
	return collectCursorPages(
		async (cursor) =>
			(
				await listHostPostings({
					query: { cursor, limit: CURSOR_PAGE_SIZE, ...window },
				})
			).data
	);
}

export async function fetchHostReductionsIn(window: HostEarningsWindow) {
	return collectCursorPages(
		async (cursor) =>
			(
				await listHostReductions({
					query: { cursor, limit: CURSOR_PAGE_SIZE, ...window },
				})
			).data
	);
}
