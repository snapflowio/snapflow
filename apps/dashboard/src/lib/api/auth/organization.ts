/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { mutationOptions, queryOptions } from '@tanstack/svelte-query';
import { organizationQueryKeys } from '#lib/api/organizations/query-keys.ts';
import { authClient } from './client.ts';
import { unwrapAuthResult } from './result.ts';

export type AuthOrganization = typeof authClient.$Infer.Organization;

export interface NewOrganization {
	name: string;
	slug: string;
}

export function createOrganizationMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ name, slug }: NewOrganization) =>
			unwrapAuthResult(
				await authClient.organization.create({
					name: name.trim(),
					slug: slug.trim(),
					keepCurrentActiveOrganization: false,
				})
			),
		meta: {
			success: 'Organization created',
			failure: 'Failed to create organization',
		},
	});
}

export async function listOrganizations(): Promise<AuthOrganization[]> {
	return unwrapAuthResult(await authClient.organization.list()) ?? [];
}

export function organizationsQueryOptions(userId: string) {
	return queryOptions({
		queryKey: [...organizationQueryKeys.list, userId] as const,
		queryFn: listOrganizations,
		enabled: Boolean(userId),
	});
}

export async function setActiveOrganization(organizationId: string) {
	return unwrapAuthResult(
		await authClient.organization.setActive({ organizationId })
	);
}

export async function openPersonalOrganization(): Promise<void> {
	const organizations = await listOrganizations();
	const personal = organizations.find((organization) => organization.personal);
	if (personal) await setActiveOrganization(personal.id);
}

export const SWITCH_ORGANIZATION_FAILED_MESSAGE =
	'Failed to switch organization';

export function setActiveOrganizationMutationOptions() {
	return mutationOptions({
		mutationFn: setActiveOrganization,
		meta: { failure: SWITCH_ORGANIZATION_FAILED_MESSAGE },
	});
}
