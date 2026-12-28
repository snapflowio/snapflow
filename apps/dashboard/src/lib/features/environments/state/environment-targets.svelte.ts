/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import { environmentsQueryOptions } from '#lib/api/environments.ts';
import { allProjectsQueryOptions } from '#lib/api/projects.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

interface EnvironmentTargetsArgs {
	projectId: string;
	excludedEnvironmentId?: string;
}

export class EnvironmentTargets {
	readonly #permission = getOrganizationPermission();
	readonly #args: () => EnvironmentTargetsArgs;
	readonly projectsQuery;
	readonly #environmentsQuery;

	readonly available = $derived(
		this.#permission.can({ projects: ['read'], environments: ['read'] })
	);
	readonly projects: readonly ChipOption[] = $derived.by(() =>
		(this.projectsQuery.data ?? []).map(({ id, name }) => ({
			value: id,
			label: name,
		}))
	);
	readonly environments: readonly ChipOption[] = $derived.by(() =>
		(this.#environmentsQuery.data ?? [])
			.filter(({ id }) => id !== this.#args().excludedEnvironmentId)
			.map(({ id, name }) => ({ value: id, label: name }))
	);

	constructor(args: () => EnvironmentTargetsArgs) {
		this.#args = args;
		this.projectsQuery = createQuery(() => ({
			...allProjectsQueryOptions(),
			enabled: this.available,
		}));
		this.#environmentsQuery = createQuery(() => {
			const { projectId } = this.#args();
			return {
				...environmentsQueryOptions(projectId),
				enabled: this.available && projectId !== '',
			};
		});
	}
}
