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
	getPaymentChannel,
	type PaymentChannel,
} from '@snapflow/api-client';
import { getPaymentChannelQueryKey } from '@snapflow/api-client/svelte-query';
import { queryOptions } from '@tanstack/svelte-query';
import { hasErrorCode } from '#lib/api/errors/api-error-details.ts';
import { ESCROW_REFRESH_INTERVAL_MILLISECONDS } from '#lib/api/settlement/escrow.ts';

export function paymentChannelQueryOptions() {
	return queryOptions({
		queryKey: getPaymentChannelQueryKey(),
		queryFn: async ({ signal }): Promise<PaymentChannel | null> => {
			try {
				return (await getPaymentChannel({ signal })).data;
			} catch (error) {
				if (hasErrorCode(error, ApiErrorCode.PaymentChannelNotFound)) {
					return null;
				}
				throw error;
			}
		},
		refetchInterval: ESCROW_REFRESH_INTERVAL_MILLISECONDS,
	});
}
