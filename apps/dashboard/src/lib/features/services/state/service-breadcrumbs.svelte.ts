/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import type { DatabaseEngine, ServiceKind } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { environmentsQueryOptions } from '#lib/api/environments.ts';
import { allProjectsQueryOptions } from '#lib/api/projects.ts';
import { environmentServicesQueryOptions } from '#lib/api/services/services.ts';
import type { ResourceCrumb } from '#lib/components/resource/resource-breadcrumbs.svelte';
import {
	environmentHref,
	projectHref,
} from '#lib/features/environments/lib/environment-routes.ts';
import { serviceHref } from '#lib/features/services/lib/navigation/service-routes.ts';
import { serviceTile } from '#lib/features/services/lib/service-kind.ts';
import Folder from '~icons/keyline-icons/folder-two-tone';

interface ServiceBreadcrumbsArgs {
	projectId: string;
	projectName: string;
	environmentId: string;
	environmentName: string;
	serviceId: string;
	serviceName: string;
	kind: ServiceKind;
	databaseEngine: DatabaseEngine | undefined;
	icon: string | null;
}

export class ServiceBreadcrumbs {
	readonly #args: () => ServiceBreadcrumbsArgs;
	readonly #projectsQuery = createQuery(() => allProjectsQueryOptions());
	readonly #environmentsQuery;
	readonly #servicesQuery;

	readonly items: readonly ResourceCrumb[] = $derived.by(() => {
		const { projectId, environmentId, serviceId, ...args } = this.#args();
		return [
			{
				label: args.projectName,
				href: projectHref(projectId),
				icon: Folder,
				switcher: {
					label: 'Switch project',
					siblings: (this.#projectsQuery.data ?? []).map(({ id, name }) => ({
						id,
						label: name,
						href: projectHref(id),
						active: id === projectId,
					})),
				},
			},
			{
				label: args.environmentName,
				href: environmentHref(projectId, environmentId),
				switcher: {
					label: 'Switch environment',
					siblings: (this.#environmentsQuery.data ?? []).map(
						({ id, name }) => ({
							id,
							label: name,
							href: environmentHref(projectId, id),
							active: id === environmentId,
						})
					),
				},
			},
			{
				label: args.serviceName,
				tile: serviceTile(args),
				switcher: {
					label: 'Switch service',
					siblings: (this.#servicesQuery.data ?? []).map((service) => ({
						id: service.id,
						label: service.name,
						href: serviceHref(service, projectId),
						active: service.id === serviceId,
					})),
				},
			},
		];
	});

	constructor(args: () => ServiceBreadcrumbsArgs) {
		this.#args = args;
		this.#environmentsQuery = createQuery(() =>
			environmentsQueryOptions(this.#args().projectId)
		);
		this.#servicesQuery = createQuery(() =>
			environmentServicesQueryOptions(this.#args().environmentId)
		);
	}
}
