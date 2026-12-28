/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	adminCancelCustomerRefund,
	adminCreateCustomerRefund,
	adminListCustomerRefunds,
	type CancelCustomerRefund,
	type CreateCustomerRefund,
} from '@snapflow/api-client';
import { adminListCustomerRefundsQueryKey } from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import { ADMIN_MONEY_KEYS } from '#lib/api/admin/settlement.ts';
import type { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';

const REFUND_PAGE_SIZE = 100;

export interface CancelRefundInput {
	refundId: string;
	body: CancelCustomerRefund;
}

export function adminAllRefundsQueryOptions() {
	return allPagesOptions(
		adminListCustomerRefundsQueryKey(),
		async (cursor, signal) =>
			(
				await adminListCustomerRefunds({
					query: { cursor, limit: REFUND_PAGE_SIZE },
					signal,
				})
			).data
	);
}

export function createRefundMutationOptions(submission: IdempotentSubmission) {
	return mutationOptions({
		mutationFn: (body: CreateCustomerRefund) =>
			submission.send(
				body,
				async (headers) =>
					(await adminCreateCustomerRefund({ body, headers })).data
			),
		meta: {
			success: 'Refund created',
			failure: 'Failed to create the refund',
			invalidates: ADMIN_MONEY_KEYS,
		},
	});
}

export function cancelRefundMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ refundId, body }: CancelRefundInput) =>
			(await adminCancelCustomerRefund({ path: { refundId }, body })).data,
		meta: {
			success: 'Refund cancelled',
			failure: 'Failed to cancel the refund',
			invalidates: ADMIN_MONEY_KEYS,
		},
	});
}
