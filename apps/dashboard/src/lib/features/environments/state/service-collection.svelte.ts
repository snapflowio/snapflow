/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MachineFull, ServiceListItem } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { allMachinesQueryOptions } from '#lib/api/machines/machines.ts';
import {
	activeSort,
	resourceListSortConfig,
	sortRows,
} from '#lib/components/resource/resource-list.ts';
import type { ResourceSortConfig } from '#lib/components/resource/resource-options.ts';
import {
	SERVICE_SORT_ACCESSORS,
	SERVICE_SORT_OPTIONS,
	serviceSearchSchema,
} from '#lib/features/environments/lib/environment-services.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import {
	serviceListMachineId,
	servicePlacementLabel,
} from '#lib/features/services/lib/service-details.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import {
	NO_SERVICE_FILTERS,
	ServiceFilters,
} from './service-filters.svelte.ts';

interface ServiceCollectionArgs {
	services: readonly ServiceListItem[];
	acrossProjects: boolean;
}

export class ServiceCollection {
	readonly #permission = getOrganizationPermission();
	readonly #params = new SearchParams(serviceSearchSchema);
	readonly #args: () => ServiceCollectionArgs;
	readonly #machinesQuery = createQuery(() => ({
		...allMachinesQueryOptions(),
		enabled: this.#permission.can({ machines: ['read'] }),
	}));
	readonly #machines: ReadonlyMap<string, MachineFull> = $derived(
		new Map(
			(this.#machinesQuery.data ?? []).map((machine) => [machine.id, machine])
		)
	);
	readonly #sort = $derived(
		activeSort(this.#params.current.sort, this.#params.current.dir)
	);

	readonly search = this.#params.text('search');
	readonly all: readonly ServiceListItem[] = $derived.by(
		() => this.#args().services
	);
	readonly filters = new ServiceFilters(() => ({
		services: this.all,
		acrossProjects: this.#args().acrossProjects,
		values: this.#params.current,
		placement: this.placement,
		update: (values) => void this.#params.update(values),
	}));
	readonly shown: readonly ServiceListItem[] = $derived.by(() => {
		const query = this.search.value.trim();
		return sortRows(
			this.all.filter((service) => this.filters.matches(service, query)),
			this.#sort,
			SERVICE_SORT_ACCESSORS
		);
	});
	readonly sortConfig: ResourceSortConfig = $derived(
		resourceListSortConfig(
			SERVICE_SORT_OPTIONS,
			this.#sort,
			(column, direction) => {
				void this.#params.update({ sort: column, dir: direction });
			}
		)
	);

	constructor(args: () => ServiceCollectionArgs) {
		this.#args = args;
	}

	placement = (service: ServiceListItem): string => {
		const machineId = serviceListMachineId(service);
		return servicePlacementLabel(
			machineId,
			machineId ? (this.#machines.get(machineId) ?? null) : null
		);
	};

	clearSearchAndFilters = (): void => {
		this.search.value = '';
		void this.#params.update({ search: '', ...NO_SERVICE_FILTERS });
	};
}
