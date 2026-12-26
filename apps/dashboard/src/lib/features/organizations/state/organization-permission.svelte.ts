/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ORGANIZATION_ROLE } from '@snapflow/organization-access';
import { createQuery } from '@tanstack/svelte-query';
import { createContext } from 'svelte';
import { effectivePermissionsQueryOptions } from '#lib/api/organizations/permissions.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import {
	grantsAccess,
	type OrganizationAccess,
	seesAllProjects,
} from '#lib/features/organizations/lib/organization-permission.ts';

export class OrganizationPermission {
	readonly #auth = getAuth();
	readonly #effective = createQuery(() =>
		effectivePermissionsQueryOptions(this.#auth.activeOrganizationId ?? '')
	);
	readonly isOwner = $derived.by(
		() => this.#effective.data?.roles.includes(ORGANIZATION_ROLE.OWNER) ?? false
	);
	readonly seesAllProjects = $derived.by(
		() => this.#effective.data?.roles.some(seesAllProjects) ?? false
	);
	readonly isPending = $derived.by(() => this.#effective.isPending);
	readonly error = $derived.by(() =>
		this.#effective.isLoadingError ? this.#effective.error : null
	);
	readonly isRetrying = $derived.by(() => this.#effective.isFetching);

	retry = (): void => {
		void this.#effective.refetch();
	};

	can = (access: OrganizationAccess): boolean =>
		grantsAccess(this.#effective.data?.permissions ?? {}, access);
}

export const [getOrganizationPermission, setOrganizationPermission] =
	createContext<OrganizationPermission>();
