/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type OpenSupportAccessGrant,
	openSupportAccessGrant,
	revokeSupportAccessGrant,
	type SupportAccessGrant,
} from '@snapflow/api-client';
import {
	listSupportAccessGrantsOptions,
	listSupportAccessGrantsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';

export function supportAccessGrantsQueryOptions() {
	return listSupportAccessGrantsOptions();
}

export function openSupportAccessGrantMutationOptions() {
	return mutationOptions({
		mutationFn: (grant: OpenSupportAccessGrant) =>
			openSupportAccessGrant({ body: grant }),
		meta: {
			success: 'Support access granted',
			failure: 'Failed to grant support access',
			invalidates: [listSupportAccessGrantsQueryKey()],
		},
	});
}

export function revokeSupportAccessGrantMutationOptions() {
	return mutationOptions({
		mutationFn: (grant: SupportAccessGrant) =>
			revokeSupportAccessGrant({ path: { grantId: grant.id } }),
		meta: {
			success: 'Support access revoked',
			failure: 'Failed to revoke support access',
			invalidates: [listSupportAccessGrantsQueryKey()],
		},
	});
}
