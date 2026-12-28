/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { error } from '@sveltejs/kit';
import type {
	QueryClient,
	QueryExecuteOptions,
	QueryKey,
} from '@tanstack/svelte-query';
import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import { isNotFoundError } from '#lib/api/errors/snapflow-error.ts';

export async function loadOrNotFound<
	TQueryFnData,
	TError,
	TData,
	TQueryData,
	TQueryKey extends QueryKey,
>(
	queryClient: QueryClient,
	options: QueryExecuteOptions<
		TQueryFnData,
		TError,
		TData,
		TQueryData,
		TQueryKey
	>,
	notFoundMessage: string
): Promise<TData | undefined> {
	try {
		return await queryClient.query(options);
	} catch (cause) {
		if (isNotFoundError(cause)) error(HttpStatus.NOT_FOUND, notFoundMessage);
		return undefined;
	}
}
