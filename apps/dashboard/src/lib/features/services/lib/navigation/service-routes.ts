/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Service, ServiceKind } from '@snapflow/api-client';
import { resolve } from '$app/paths';

const APPLICATION_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/environments/[environmentId]/applications/[applicationId]';
const COMPOSE_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/environments/[environmentId]/compose/[composeId]';
const DATABASE_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/environments/[environmentId]/databases/[databaseId]';

export const ServicePage = {
	Overview: 'overview',
	General: 'general',
	Environment: 'environment',
	Containers: 'containers',
	Domains: 'domains',
	Storage: 'storage',
	Ports: 'ports',
	Redirects: 'redirects',
	BasicAuth: 'basic-auth',
	ExternalAccess: 'external-access',
	Resources: 'resources',
	HealthCheck: 'health-check',
	Placement: 'placement',
	Rollback: 'rollback',
	Metrics: 'metrics',
	Deployments: 'deployments',
	Logs: 'logs',
	Terminal: 'terminal',
	Files: 'files',
	Backups: 'backups',
	VolumeBackups: 'volume-backups',
	Schedules: 'schedules',
	AutoDeploy: 'auto-deploy',
	Previews: 'previews',
	Patches: 'patches',
} as const;

export type ServicePage = (typeof ServicePage)[keyof typeof ServicePage];

const APPLICATION_ROUTES = {
	[ServicePage.Overview]: APPLICATION_ROUTE,
	[ServicePage.General]: `${APPLICATION_ROUTE}/general`,
	[ServicePage.Patches]: `${APPLICATION_ROUTE}/patches`,
	[ServicePage.Environment]: `${APPLICATION_ROUTE}/environment`,
	[ServicePage.Domains]: `${APPLICATION_ROUTE}/domains`,
	[ServicePage.Storage]: `${APPLICATION_ROUTE}/storage`,
	[ServicePage.Ports]: `${APPLICATION_ROUTE}/ports`,
	[ServicePage.Redirects]: `${APPLICATION_ROUTE}/redirects`,
	[ServicePage.BasicAuth]: `${APPLICATION_ROUTE}/basic-auth`,
	[ServicePage.Resources]: `${APPLICATION_ROUTE}/resources`,
	[ServicePage.HealthCheck]: `${APPLICATION_ROUTE}/health-check`,
	[ServicePage.Placement]: `${APPLICATION_ROUTE}/placement`,
	[ServicePage.Rollback]: `${APPLICATION_ROUTE}/rollback`,
	[ServicePage.Metrics]: `${APPLICATION_ROUTE}/metrics`,
	[ServicePage.Deployments]: `${APPLICATION_ROUTE}/deployments`,
	[ServicePage.Logs]: `${APPLICATION_ROUTE}/logs`,
	[ServicePage.Terminal]: `${APPLICATION_ROUTE}/terminal`,
	[ServicePage.Files]: `${APPLICATION_ROUTE}/files`,
	[ServicePage.Schedules]: `${APPLICATION_ROUTE}/schedules`,
	[ServicePage.AutoDeploy]: `${APPLICATION_ROUTE}/auto-deploy`,
	[ServicePage.Previews]: `${APPLICATION_ROUTE}/previews`,
	[ServicePage.VolumeBackups]: `${APPLICATION_ROUTE}/volume-backups`,
} as const;

const COMPOSE_ROUTES = {
	[ServicePage.Overview]: COMPOSE_ROUTE,
	[ServicePage.General]: `${COMPOSE_ROUTE}/general`,
	[ServicePage.Patches]: `${COMPOSE_ROUTE}/patches`,
	[ServicePage.Environment]: `${COMPOSE_ROUTE}/environment`,
	[ServicePage.Containers]: `${COMPOSE_ROUTE}/containers`,
	[ServicePage.Domains]: `${COMPOSE_ROUTE}/domains`,
	[ServicePage.Storage]: `${COMPOSE_ROUTE}/storage`,
	[ServicePage.Ports]: `${COMPOSE_ROUTE}/ports`,
	[ServicePage.Resources]: `${COMPOSE_ROUTE}/resources`,
	[ServicePage.Placement]: `${COMPOSE_ROUTE}/placement`,
	[ServicePage.Metrics]: `${COMPOSE_ROUTE}/metrics`,
	[ServicePage.Deployments]: `${COMPOSE_ROUTE}/deployments`,
	[ServicePage.Logs]: `${COMPOSE_ROUTE}/logs`,
	[ServicePage.Terminal]: `${COMPOSE_ROUTE}/terminal`,
	[ServicePage.Files]: `${COMPOSE_ROUTE}/files`,
	[ServicePage.Schedules]: `${COMPOSE_ROUTE}/schedules`,
	[ServicePage.AutoDeploy]: `${COMPOSE_ROUTE}/auto-deploy`,
	[ServicePage.Backups]: `${COMPOSE_ROUTE}/backups`,
	[ServicePage.VolumeBackups]: `${COMPOSE_ROUTE}/volume-backups`,
} as const;

const DATABASE_ROUTES = {
	[ServicePage.Overview]: DATABASE_ROUTE,
	[ServicePage.General]: `${DATABASE_ROUTE}/general`,
	[ServicePage.Environment]: `${DATABASE_ROUTE}/environment`,
	[ServicePage.Storage]: `${DATABASE_ROUTE}/storage`,
	[ServicePage.Resources]: `${DATABASE_ROUTE}/resources`,
	[ServicePage.HealthCheck]: `${DATABASE_ROUTE}/health-check`,
	[ServicePage.Placement]: `${DATABASE_ROUTE}/placement`,
	[ServicePage.Rollback]: `${DATABASE_ROUTE}/rollback`,
	[ServicePage.ExternalAccess]: `${DATABASE_ROUTE}/external-access`,
	[ServicePage.Metrics]: `${DATABASE_ROUTE}/metrics`,
	[ServicePage.Deployments]: `${DATABASE_ROUTE}/deployments`,
	[ServicePage.Logs]: `${DATABASE_ROUTE}/logs`,
	[ServicePage.Terminal]: `${DATABASE_ROUTE}/terminal`,
	[ServicePage.Files]: `${DATABASE_ROUTE}/files`,
	[ServicePage.Backups]: `${DATABASE_ROUTE}/backups`,
	[ServicePage.VolumeBackups]: `${DATABASE_ROUTE}/volume-backups`,
} as const;

const SERVICE_ROUTES = {
	[ServiceKind.Application]: APPLICATION_ROUTES,
	[ServiceKind.Compose]: COMPOSE_ROUTES,
	[ServiceKind.Database]: DATABASE_ROUTES,
} as const satisfies Record<
	ServiceKind,
	Readonly<Partial<Record<ServicePage, string>>>
>;

export type ServicePageOf<Kind extends ServiceKind> =
	keyof (typeof SERVICE_ROUTES)[Kind] & ServicePage;

export type ServiceLocation = Pick<Service, 'id' | 'kind' | 'environmentId'>;

export function servicePageRoute(
	kind: ServiceKind,
	page: ServicePage
): string | undefined {
	const routes: Readonly<Partial<Record<ServicePage, string>>> =
		SERVICE_ROUTES[kind];
	return routes[page];
}

function routedPage<Page extends ServicePage>(
	routes: Readonly<Record<Page, string>>,
	page: ServicePage
): Page | typeof ServicePage.Overview {
	const isRouted = (candidate: ServicePage): candidate is Page =>
		Object.hasOwn(routes, candidate);
	return isRouted(page) ? page : ServicePage.Overview;
}

export function servicePageHref(
	service: ServiceLocation,
	projectId: string,
	page: ServicePage
): string {
	const environmentId = service.environmentId;
	switch (service.kind) {
		case ServiceKind.Application:
			return resolve(APPLICATION_ROUTES[routedPage(APPLICATION_ROUTES, page)], {
				projectId,
				environmentId,
				applicationId: service.id,
			});
		case ServiceKind.Compose:
			return resolve(COMPOSE_ROUTES[routedPage(COMPOSE_ROUTES, page)], {
				projectId,
				environmentId,
				composeId: service.id,
			});
		case ServiceKind.Database:
			return resolve(DATABASE_ROUTES[routedPage(DATABASE_ROUTES, page)], {
				projectId,
				environmentId,
				databaseId: service.id,
			});
	}
}

export function serviceHref(
	service: ServiceLocation,
	projectId: string
): string {
	return servicePageHref(service, projectId, ServicePage.Overview);
}
