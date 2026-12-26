/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EnvironmentSummary, Service } from '@snapflow/api-client';
import { type CreateQueryResult, createQueries } from '@tanstack/svelte-query';
import { SvelteMap } from 'svelte/reactivity';
import { environmentServicesQueryOptions } from '#lib/api/services/services.ts';
import {
	type CheckboxState,
	INDETERMINATE,
} from '#lib/components/ui/checkbox/checkbox.svelte';

export type SelectableEnvironment = Pick<EnvironmentSummary, 'id' | 'name'>;

export interface ServiceGroup {
	environment: SelectableEnvironment;
	services: readonly Service[];
}

function combineServices(results: readonly CreateQueryResult<Service[]>[]) {
	const lists = results.map(({ data }) => data);
	return {
		data: lists.every((services) => services !== undefined) ? lists : undefined,
		isError: results.some(({ isError }) => isError),
		isFetching: results.some(({ isFetching }) => isFetching),
		refetch: () => Promise.all(results.map((result) => result.refetch())),
	};
}

export class ServiceSelection {
	readonly #preselected: () => readonly string[] | undefined;
	readonly #changed = new SvelteMap<string, boolean>();
	readonly query: ReturnType<typeof combineServices>;
	readonly groups: readonly ServiceGroup[];

	constructor(
		environments: () => readonly SelectableEnvironment[],
		preselected: () => readonly string[] | undefined = () => undefined
	) {
		this.#preselected = preselected;
		this.query = createQueries(() => ({
			queries: environments().map(({ id }) =>
				environmentServicesQueryOptions(id)
			),
			combine: combineServices,
		}));
		this.groups = $derived(
			environments().map((environment, index) => ({
				environment,
				services: this.query.data?.[index] ?? [],
			}))
		);
	}

	get ready(): boolean {
		return this.query.data !== undefined;
	}

	get complete(): boolean {
		return this.groups.every((group) => this.groupState(group) === true);
	}

	get serviceIds(): string[] {
		return this.groups.flatMap(({ services }) =>
			services.map(({ id }) => id).filter(this.includes)
		);
	}

	includes = (serviceId: string): boolean =>
		this.#changed.get(serviceId) ??
		this.#preselected()?.includes(serviceId) ??
		true;

	groupState = ({ services }: ServiceGroup): CheckboxState => {
		const included = services.filter(({ id }) => this.includes(id)).length;
		if (included === services.length) return true;
		return included > 0 && INDETERMINATE;
	};

	toggle = (services: readonly Service[], included: boolean): void => {
		for (const { id } of services) this.#changed.set(id, included);
	};
}
