/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	deleteActiveOrganization,
	type UpdateOrganizationSettings,
	updateOrganizationSettings,
} from '@snapflow/api-client';
import {
	getOrganizationSettingsOptions,
	getOrganizationSettingsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import { authClient } from '#lib/api/auth/client.ts';
import { unwrapAuthResult } from '#lib/api/auth/result.ts';
import { organizationQueryKeys } from './query-keys.ts';

export interface OrganizationIdentityValues {
	name: string;
	slug: string;
}

export type OrganizationDefaultsValues = Required<UpdateOrganizationSettings>;

export interface IdentityChange {
	data: OrganizationIdentityValues;
	organizationId: string;
}

export function organizationSettingsQueryOptions() {
	return getOrganizationSettingsOptions();
}

export function organizationIdentityMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ data, organizationId }: IdentityChange) =>
			unwrapAuthResult(
				await authClient.organization.update({ organizationId, data })
			),
		meta: {
			success: 'Organization updated',
			failure: 'Failed to update organization',
			invalidates: [organizationQueryKeys.list],
		},
	});
}

export function organizationDefaultsMutationOptions() {
	return mutationOptions({
		mutationFn: (body: UpdateOrganizationSettings) =>
			updateOrganizationSettings({ body }),
		meta: {
			failure: 'Failed to update organization defaults',
			invalidates: [getOrganizationSettingsQueryKey()],
		},
	});
}

export function deleteOrganizationMutationOptions() {
	return mutationOptions({
		mutationFn: () => deleteActiveOrganization(),
		meta: { failure: 'Failed to delete organization' },
	});
}
