/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	MemberProjectAccess as MemberProjectAccessGrant,
	ServiceListItem,
} from '@snapflow/api-client';
import {
	createMutation,
	createQuery,
	useQueryClient,
} from '@tanstack/svelte-query';
import { SvelteSet } from 'svelte/reactivity';
import {
	memberAccessQueryOptions,
	replaceMemberAccessMutationOptions,
} from '#lib/api/member-access.ts';
import type { OrganizationMember } from '#lib/api/organizations/members.ts';
import {
	allProjectsQueryOptions,
	projectQueryOptions,
} from '#lib/api/projects.ts';
import { allServicesQueryOptions } from '#lib/api/services/services.ts';
import {
	type CheckboxState,
	INDETERMINATE,
} from '#lib/components/ui/checkbox/checkbox.svelte';
import {
	GrantState,
	type ProjectGrants,
	type ProjectScope,
	serviceGranted,
	toggleEnvironment,
	toggleProject,
	toggleService,
	toProjectGrants,
	toReplaceMemberAccess,
} from '#lib/features/organizations/lib/member-project-access.ts';
import { matchesSearch } from '#lib/utils/text.ts';

const GRANT_CHECKBOX_STATE: Readonly<Record<GrantState, CheckboxState>> = {
	[GrantState.None]: false,
	[GrantState.Partial]: INDETERMINATE,
	[GrantState.Full]: true,
};

export class MemberProjectAccess {
	readonly #queryClient = useQueryClient();
	readonly #member: () => OrganizationMember | null;
	readonly #memberId = $derived.by(() => this.#member()?.id ?? '');
	readonly #open = $derived(this.#memberId !== '');

	readonly accessQuery;
	readonly projectsQuery;
	readonly servicesQuery;
	readonly saveMutation = createMutation(() =>
		replaceMemberAccessMutationOptions()
	);

	readonly #savedGrants = $derived.by(() =>
		toProjectGrants(this.accessQuery.data)
	);
	grants: ProjectGrants = $derived(this.#savedGrants);
	readonly dirty = $derived(this.grants !== this.#savedGrants);
	readonly expanded = new SvelteSet<string>();
	search = $state('');
	readonly unrestricted = $derived.by(
		() => this.accessQuery.data?.unrestricted ?? false
	);
	readonly projects = $derived.by(() => this.projectsQuery.data ?? []);
	readonly visibleProjects = $derived.by(() =>
		this.projects.filter((project) =>
			matchesSearch(this.search, [project.name])
		)
	);
	readonly selectedCount = $derived(this.grants.size);
	readonly allExpanded = $derived(
		this.visibleProjects.length > 0 &&
			this.visibleProjects.every((project) => this.expanded.has(project.id))
	);
	readonly #servicesByEnvironment = $derived.by(() =>
		Map.groupBy(
			this.servicesQuery.data ?? [],
			({ environmentId }) => environmentId
		)
	);
	readonly unavailableQuery = $derived.by(() => {
		const missing = [
			this.accessQuery,
			this.projectsQuery,
			this.servicesQuery,
		].filter(({ data }) => data === undefined);
		return missing.find(({ isError }) => isError) ?? missing[0];
	});
	readonly canSave = $derived(
		this.unavailableQuery === undefined && !this.unrestricted
	);

	constructor(member: () => OrganizationMember | null) {
		this.#member = member;
		this.accessQuery = createQuery(() => ({
			...memberAccessQueryOptions(this.#memberId),
			enabled: this.#open,
		}));
		this.projectsQuery = createQuery(() => ({
			...allProjectsQueryOptions(),
			enabled: this.#open,
		}));
		this.servicesQuery = createQuery(() => ({
			...allServicesQueryOptions(),
			enabled: this.#open,
		}));
	}

	#scope = (projectId: string): ProjectScope => ({
		projectId,
		environmentIds:
			this.#queryClient
				.getQueryData(projectQueryOptions(projectId).queryKey)
				?.environments.map(({ id }) => id) ?? [],
		serviceIdsOf: (environmentIds) =>
			environmentIds.flatMap((environmentId) =>
				this.servicesOf(environmentId).map(({ id }) => id)
			),
	});

	servicesOf = (environmentId: string): readonly ServiceListItem[] =>
		this.#servicesByEnvironment.get(environmentId) ?? [];

	toggleExpanded = (projectId: string): void => {
		if (this.expanded.has(projectId)) this.expanded.delete(projectId);
		else this.expanded.add(projectId);
	};

	toggleExpandAll = (): void => {
		if (this.allExpanded) {
			this.expanded.clear();
			return;
		}
		for (const project of this.visibleProjects) this.expanded.add(project.id);
	};

	grantOf = (projectId: string): MemberProjectAccessGrant | undefined =>
		this.grants.get(projectId);

	checkboxState = (state: GrantState): CheckboxState =>
		GRANT_CHECKBOX_STATE[state];

	serviceChecked = (
		projectId: string,
		environmentId: string,
		serviceId: string
	): boolean =>
		serviceGranted(this.grants.get(projectId), environmentId, serviceId);

	setProject = (projectId: string, on: boolean): void => {
		this.grants = toggleProject(this.grants, projectId, on);
	};

	setEnvironment = (
		projectId: string,
		environmentId: string,
		on: boolean
	): void => {
		this.grants = toggleEnvironment(
			this.grants,
			this.#scope(projectId),
			environmentId,
			on
		);
	};

	setService = (
		projectId: string,
		environmentId: string,
		serviceId: string,
		on: boolean
	): void => {
		this.grants = toggleService(
			this.grants,
			this.#scope(projectId),
			environmentId,
			serviceId,
			on
		);
	};

	save = (onSaved: () => void): void => {
		this.saveMutation.mutate(
			{
				path: { memberId: this.#memberId },
				body: toReplaceMemberAccess(this.grants),
			},
			{ onSuccess: onSaved }
		);
	};
}
