/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DomainListItem } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { allDomainsQueryOptions } from '#lib/api/domains.ts';
import {
	passesFilter,
	quickFilterTags,
	uniqueOptions,
} from '#lib/components/resource/filter/quick-filter.ts';
import type { ResourceQuickFilterField } from '#lib/components/resource/filter/resource-filter-panel.svelte';
import type { ResourceFilterTag } from '#lib/components/resource/resource-options.ts';
import {
	DOMAIN_STATE_OPTIONS,
	domainStatesSchema,
	domainsOverviewSchema,
} from '#lib/features/overview/lib/overview-lists.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';

export class DomainsOverview {
	readonly #params = new SearchParams(domainsOverviewSchema);
	readonly search = this.#params.text('search');
	readonly query = createQuery(() => allDomainsQueryOptions());
	readonly fields: readonly ResourceQuickFilterField[] = $derived([
		{
			id: 'project',
			label: 'Project',
			options: uniqueOptions(
				(this.query.data ?? []).map(({ service }) => ({
					value: service.projectId,
					label: service.projectName,
				}))
			),
			values: this.#params.current.project,
			onChange: (project) => void this.#params.update({ project }),
		},
		{
			id: 'state',
			label: 'Certificate',
			options: DOMAIN_STATE_OPTIONS,
			values: this.#params.current.state,
			onChange: (state) =>
				void this.#params.update({ state: domainStatesSchema.parse(state) }),
		},
	]);
	readonly filterTags: ResourceFilterTag[] = $derived(
		quickFilterTags(this.fields)
	);
	readonly shown: readonly DomainListItem[] = $derived.by(() => {
		const { project, state } = this.#params.current;
		const search = this.search.value.trim();
		return (this.query.data ?? []).filter(
			(domain) =>
				passesFilter(project, domain.service.projectId) &&
				passesFilter(state, domain.verificationState) &&
				matchesSearch(search, [
					domain.host,
					domain.service.name,
					domain.service.projectName,
				])
		);
	});

	clearSearchAndFilters = (): void => {
		this.search.value = '';
		void this.#params.update({ search: '', project: [], state: [] });
	};
}
