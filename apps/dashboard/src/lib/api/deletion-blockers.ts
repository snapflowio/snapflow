/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	cancelAccountDeletion,
	deleteAccountForfeitingFunds,
	scheduleAccountDeletion,
} from '@snapflow/api-client';
import {
	getAccountDeletionBlockersOptions,
	getAccountDeletionBlockersQueryKey,
	getActiveOrganizationDeletionBlockersOptions,
} from '@snapflow/api-client/svelte-query';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';

export function accountDeletionBlockersQueryOptions() {
	return { ...getAccountDeletionBlockersOptions(), staleTime: 0 };
}

export function organizationDeletionBlockersQueryOptions() {
	return { ...getActiveOrganizationDeletionBlockersOptions(), staleTime: 0 };
}

export async function scheduleUserAccountDeletion(
	destinationAddress: string
): Promise<void> {
	await scheduleAccountDeletion({ body: { destinationAddress } });
}

export async function deleteUserAccountForfeiting(
	forfeitMicroUsd: string
): Promise<void> {
	await deleteAccountForfeitingFunds({ body: { forfeitMicroUsd } });
}

export function cancelAccountDeletionMutationOptions() {
	return appMutationOptions({
		mutationFn: async () => {
			await cancelAccountDeletion();
		},
		meta: {
			invalidates: [getAccountDeletionBlockersQueryKey()],
			success: 'Account deletion cancelled',
			failure: 'Could not cancel the account deletion',
		},
	});
}
