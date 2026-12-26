/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	adminApproveEmergencySupportAccess,
	adminRequestEmergencySupportAccess,
	adminRevokeEmergencySupportAccess,
	type RequestEmergencySupportAccess,
	type SupportAccessGrant,
} from '@snapflow/api-client';
import {
	adminListSupportAccessGrantsOptions,
	adminListSupportAccessGrantsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';

function grantsQueryKey(organizationId: string) {
	return adminListSupportAccessGrantsQueryKey({ path: { organizationId } });
}

export function adminSupportAccessGrantsQueryOptions(organizationId: string) {
	return adminListSupportAccessGrantsOptions({ path: { organizationId } });
}

export function requestEmergencySupportAccessMutationOptions(
	organizationId: string
) {
	return mutationOptions({
		mutationFn: (request: RequestEmergencySupportAccess) =>
			adminRequestEmergencySupportAccess({
				path: { organizationId },
				body: request,
			}),
		meta: {
			success: 'Emergency access requested. A second admin must approve it.',
			failure: 'Failed to request emergency access',
			invalidates: [grantsQueryKey(organizationId)],
		},
	});
}

export function approveEmergencySupportAccessMutationOptions(
	organizationId: string
) {
	return mutationOptions({
		mutationFn: (grant: SupportAccessGrant) =>
			adminApproveEmergencySupportAccess({ path: { grantId: grant.id } }),
		meta: {
			success: 'Emergency access approved',
			failure: 'Failed to approve emergency access',
			invalidates: [grantsQueryKey(organizationId)],
		},
	});
}

export function revokeEmergencySupportAccessMutationOptions(
	organizationId: string
) {
	return mutationOptions({
		mutationFn: (grant: SupportAccessGrant) =>
			adminRevokeEmergencySupportAccess({ path: { grantId: grant.id } }),
		meta: {
			success: 'Emergency access revoked',
			failure: 'Failed to revoke emergency access',
			invalidates: [grantsQueryKey(organizationId)],
		},
	});
}
