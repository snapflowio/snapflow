/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ServiceKind,
	type ServiceListItem,
	ServiceRuntimeState,
	ServiceStatus,
} from '@snapflow/api-client';
import * as z from 'zod';
import { passesFilter } from '#lib/components/resource/filter/quick-filter.ts';
import {
	type ResourceListSortAccessors,
	type ResourceListSortOption,
	sortColumnSchema,
	sortDirectionSchema,
} from '#lib/components/resource/resource-list.ts';
import { serviceListMachineId } from '#lib/features/services/lib/service-details.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';
import { matchesSearch } from '#lib/utils/text.ts';

export const SERVICE_SEARCH_PLACEHOLDER = 'Search services';

const SORT_COLUMNS = ['name', 'kind', 'deployed', 'created'] as const;
type ServiceSortColumn = (typeof SORT_COLUMNS)[number];

export const SERVICE_SORT_OPTIONS: readonly ResourceListSortOption<ServiceSortColumn>[] =
	[
		{ id: 'name', label: 'Name' },
		{ id: 'kind', label: 'Type' },
		{ id: 'deployed', label: 'Last deployment' },
		{ id: 'created', label: 'Created' },
	];

export const SERVICE_SORT_ACCESSORS: ResourceListSortAccessors<
	ServiceListItem,
	ServiceSortColumn
> = {
	name: (service) => service.name,
	kind: (service) => service.kind,
	deployed: (service) => service.lastDeployedAt,
	created: (service) => service.createdAt,
};

export const NO_MACHINE = 'none';

const serviceKindSchema = z.enum(ServiceKind);
const runtimeStateSchema = z.enum(ServiceRuntimeState);
const serviceStatusSchema = z.enum(ServiceStatus);

export function isServiceKind(value: string): value is ServiceKind {
	return serviceKindSchema.safeParse(value).success;
}

export function isRuntimeState(value: string): value is ServiceRuntimeState {
	return runtimeStateSchema.safeParse(value).success;
}

export function isServiceStatus(value: string): value is ServiceStatus {
	return serviceStatusSchema.safeParse(value).success;
}

export const serviceSearchSchema = z.object({
	search: z.string().catch(''),
	project: searchParamArray(z.string()).catch([]),
	kind: searchParamArray(serviceKindSchema).catch([]),
	state: searchParamArray(runtimeStateSchema).catch([]),
	deploy: searchParamArray(serviceStatusSchema).catch([]),
	machine: searchParamArray(z.string()).catch([]),
	tag: searchParamArray(z.string()).catch([]),
	sort: sortColumnSchema(SORT_COLUMNS),
	dir: sortDirectionSchema,
});

export type ServiceFilterValues = Pick<
	z.output<typeof serviceSearchSchema>,
	'project' | 'kind' | 'state' | 'deploy' | 'machine' | 'tag'
>;

export function serviceMachineFilterValue(service: ServiceListItem): string {
	return serviceListMachineId(service) ?? NO_MACHINE;
}

export function matchesService(
	service: ServiceListItem,
	search: string,
	filters: ServiceFilterValues
): boolean {
	return (
		matchesSearch(search, [
			service.name,
			service.description,
			...service.domains.map(({ host }) => host),
			...service.tags.map(({ name }) => name),
		]) &&
		passesFilter(filters.project, service.projectId) &&
		passesFilter(filters.kind, service.kind) &&
		passesFilter(filters.state, service.runtimeState) &&
		passesFilter(filters.deploy, service.status) &&
		passesFilter(filters.machine, serviceMachineFilterValue(service)) &&
		(filters.tag.length === 0 ||
			service.tags.some(({ id }) => filters.tag.includes(id)))
	);
}
