/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import {
	templateDeploymentsQueryOptions,
	templatesQueryOptions,
} from '#lib/api/templates.ts';
import { ClientPagination } from '#lib/components/resource/resource-client-pagination.svelte.ts';
import {
	activeSort,
	resourceListSortConfig,
	sortRows,
} from '#lib/components/resource/resource-list.ts';
import type { ResourceSortConfig } from '#lib/components/resource/resource-options.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import {
	DEPLOYMENT_SORT_ACCESSORS,
	DEPLOYMENT_SORT_OPTIONS,
	type DeploymentRow,
	deploymentsSearchSchema,
	matchesDeployment,
} from '#lib/features/templates/lib/template-deployments-list.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';

export class TemplateDeploymentsList {
	readonly #permission = getOrganizationPermission();
	readonly #params = new SearchParams(deploymentsSearchSchema);
	readonly search = this.#params.text('search');
	readonly deploymentsQuery = createQuery(() =>
		templateDeploymentsQueryOptions()
	);
	readonly #templatesQuery = createQuery(() => templatesQueryOptions());

	readonly canWrite = $derived(this.#permission.can({ sandboxes: ['write'] }));
	readonly #sort = $derived(
		activeSort(this.#params.current.sort, this.#params.current.dir)
	);
	readonly #templates = $derived(
		new Map(
			(this.#templatesQuery.data ?? []).map((template) => [
				template.id,
				template,
			])
		)
	);
	readonly rows: readonly DeploymentRow[] = $derived.by(() => {
		const rows = (this.deploymentsQuery.data ?? [])
			.map((deployment) => ({
				deployment,
				template: this.#templates.get(deployment.templateId),
			}))
			.filter((row) => matchesDeployment(row, this.search.value));
		return sortRows(rows, this.#sort, DEPLOYMENT_SORT_ACCESSORS);
	});
	readonly pagination = new ClientPagination(
		() => this.rows,
		() => [this.search.value, this.#sort]
	);
	readonly sortConfig: ResourceSortConfig = $derived(
		resourceListSortConfig(
			DEPLOYMENT_SORT_OPTIONS,
			this.#sort,
			(column, direction) => {
				void this.#params.update({ sort: column, dir: direction });
			}
		)
	);

	open = (deploymentId: string): void => {
		void goto(
			resolve('/(app)/(dashboard)/deployments/[deploymentId]', {
				deploymentId,
			})
		);
	};

	clearSearch = (): void => {
		this.search.value = '';
		void this.#params.update({ search: '' });
	};
}
