/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateQueryResult,
	createQuery,
	type QueryClient,
	useQueryClient,
} from '@tanstack/svelte-query';
import { watch } from 'runed';
import { createContext } from 'svelte';
import {
	type AuthOrganization,
	openPersonalOrganization,
	organizationsQueryOptions,
	SWITCH_ORGANIZATION_FAILED_MESSAGE,
} from '#lib/api/auth/organization.ts';
import {
	isOrganizationScopedQuery,
	isUserScopedQuery,
} from '#lib/api/auth/query-scope.ts';
import { AUTH_ROLE, hasAuthRole } from '#lib/api/auth/role.ts';
import {
	AUTH_SESSION_DEPENDENCY,
	type AuthSession,
	authQueryKeys,
	awaitsSecondFactor,
	listenSessionChanged,
	refreshSession,
	sessionQueryOptions,
} from '#lib/api/auth/session.ts';
import { setActiveOrganizationContext } from '#lib/api/client/organization-context.ts';
import { showApiError } from '#lib/api/errors/show-api-error.ts';
import { organizationQueryKeys } from '#lib/api/organizations/query-keys.ts';
import { invalidate } from '$app/navigation';

export class AuthState {
	readonly #queryClient: QueryClient;
	readonly #session: CreateQueryResult<AuthSession | null>;
	readonly #organizations: CreateQueryResult<AuthOrganization[]>;
	#cacheOwnerId = $state<string | null>(null);
	readonly #isPending = $derived.by(() => this.#session.isPending);
	readonly session = $derived.by(() => this.#session.data ?? null);
	readonly user = $derived(this.session?.user ?? null);
	readonly isAdmin = $derived(hasAuthRole(this.user?.role, AUTH_ROLE.ADMIN));
	readonly awaitsSecondFactor = $derived(
		this.session !== null && awaitsSecondFactor(this.session)
	);
	readonly activeOrganizationId = $derived(
		this.session?.session.activeOrganizationId ?? null
	);
	readonly organizations = $derived.by(() => this.#organizations.data ?? []);
	readonly activeOrganization = $derived(
		this.organizations.find(({ id }) => id === this.activeOrganizationId) ??
			null
	);
	readonly organizationsFailed = $derived.by(
		() => this.#organizations.isLoadingError
	);
	readonly #userId = $derived(this.user?.id ?? null);
	readonly userReady = $derived(
		this.#userId !== null && this.#userId === this.#cacheOwnerId
	);

	constructor(queryClient: QueryClient = useQueryClient()) {
		this.#queryClient = queryClient;
		this.#session = createQuery(
			() => sessionQueryOptions(),
			() => queryClient
		);
		this.#cacheOwnerId = this.#userId;
		this.#organizations = createQuery(
			() => organizationsQueryOptions(this.#cacheOwnerId ?? ''),
			() => queryClient
		);
		$effect(() => listenSessionChanged(this.#markSessionChanged));

		watch(
			() => this.#userId,
			(userId) => {
				if (this.#isPending) return;
				this.#queryClient.removeQueries({ predicate: isUserScopedQuery });
				this.#queryClient.getMutationCache().clear();
				this.#cacheOwnerId = userId;
				void invalidate(AUTH_SESSION_DEPENDENCY);
			},
			{ lazy: true }
		);

		watch(
			() => this.awaitsSecondFactor,
			(awaits) => {
				if (!awaits && this.user) void invalidate(AUTH_SESSION_DEPENDENCY);
			},
			{ lazy: true }
		);

		watch(
			() => this.activeOrganizationId,
			(organizationId, previousOrganizationId) => {
				if (this.#isPending) return;
				setActiveOrganizationContext(organizationId);
				if (previousOrganizationId === undefined) return;
				this.#queryClient.getMutationCache().clear();
				void this.#queryClient.resetQueries({
					predicate: isOrganizationScopedQuery,
				});
				void this.refetchOrganizations();
			}
		);
	}

	refetch = (): Promise<void> => refreshSession(this.#queryClient);

	refetchOrganizations = (): Promise<void> =>
		this.#queryClient.invalidateQueries({
			queryKey: organizationQueryKeys.list,
		});

	openPersonalOrganization = async (): Promise<void> => {
		try {
			await openPersonalOrganization();
		} catch (error) {
			showApiError(error, SWITCH_ORGANIZATION_FAILED_MESSAGE);
		}
		await this.refetch();
	};

	#markSessionChanged = (): void => {
		void this.#queryClient.invalidateQueries(
			{ queryKey: authQueryKeys.session() },
			{ cancelRefetch: false }
		);
	};
}

export const [getAuth, setAuth] = createContext<AuthState>();
