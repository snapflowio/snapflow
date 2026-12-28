/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ServiceListItem } from '@snapflow/api-client';
import {
	quickFilterTags,
	uniqueOptions,
} from '#lib/components/resource/filter/quick-filter.ts';
import type { ResourceQuickFilterField } from '#lib/components/resource/filter/resource-filter-panel.svelte';
import type { ResourceFilterTag } from '#lib/components/resource/resource-options.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import {
	isRuntimeState,
	isServiceKind,
	isServiceStatus,
	matchesService,
	NO_MACHINE,
	type ServiceFilterValues,
	serviceMachineFilterValue,
} from '#lib/features/environments/lib/environment-services.ts';
import {
	SERVICE_DEPLOY_STATUS_OPTIONS,
	SERVICE_STATE_OPTIONS,
} from '#lib/features/services/lib/service-details.ts';
import { SERVICE_KIND_OPTIONS } from '#lib/features/services/lib/service-kind.ts';
import { NOT_PLACED_LABEL } from '#lib/features/workloads/lib/workload-machine.ts';

interface ServiceFiltersArgs {
	services: readonly ServiceListItem[];
	acrossProjects: boolean;
	values: ServiceFilterValues;
	placement: (service: ServiceListItem) => string;
	update: (values: Partial<ServiceFilterValues>) => void;
}

export const NO_SERVICE_FILTERS: ServiceFilterValues = {
	project: [],
	kind: [],
	state: [],
	deploy: [],
	machine: [],
	tag: [],
};

export class ServiceFilters {
	readonly #args: () => ServiceFiltersArgs;

	readonly #projectOptions: readonly ChipOption[] = $derived.by(() =>
		uniqueOptions(
			this.#args().services.map(({ projectId, projectName }) => ({
				value: projectId,
				label: projectName,
			}))
		)
	);
	readonly #machineOptions: readonly ChipOption[] = $derived.by(() => {
		const { services, placement } = this.#args();
		return uniqueOptions(
			services.map((service) => {
				const value = serviceMachineFilterValue(service);
				return {
					value,
					label: value === NO_MACHINE ? NOT_PLACED_LABEL : placement(service),
				};
			})
		);
	});
	readonly #tagOptions: readonly ChipOption[] = $derived.by(() =>
		uniqueOptions(
			this.#args().services.flatMap(({ tags }) =>
				tags.map(({ id, name }) => ({ value: id, label: name }))
			)
		)
	);
	readonly fields: readonly ResourceQuickFilterField[] = $derived.by(() => {
		const { acrossProjects, values, update } = this.#args();
		const projectField: ResourceQuickFilterField = {
			id: 'project',
			label: 'Project',
			options: this.#projectOptions,
			values: values.project,
			onChange: (project) => update({ project }),
		};
		return [
			...(acrossProjects ? [projectField] : []),
			{
				id: 'kind',
				label: 'Type',
				options: SERVICE_KIND_OPTIONS,
				values: values.kind,
				onChange: (kind) => update({ kind: kind.filter(isServiceKind) }),
			},
			{
				id: 'state',
				label: 'Status',
				options: SERVICE_STATE_OPTIONS,
				values: values.state,
				onChange: (state) => update({ state: state.filter(isRuntimeState) }),
			},
			{
				id: 'deploy',
				label: 'Last deployment',
				options: SERVICE_DEPLOY_STATUS_OPTIONS,
				values: values.deploy,
				onChange: (deploy) =>
					update({ deploy: deploy.filter(isServiceStatus) }),
			},
			{
				id: 'machine',
				label: 'Machine',
				options: this.#machineOptions,
				values: values.machine,
				onChange: (machine) => update({ machine }),
			},
			{
				id: 'tag',
				label: 'Tags',
				options: this.#tagOptions,
				values: values.tag,
				onChange: (tag) => update({ tag }),
			},
		];
	});
	readonly tags: ResourceFilterTag[] = $derived(quickFilterTags(this.fields));

	constructor(args: () => ServiceFiltersArgs) {
		this.#args = args;
	}

	matches = (service: ServiceListItem, search: string): boolean =>
		matchesService(service, search, this.#args().values);
}
