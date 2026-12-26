/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DatabaseEngine, EnvironmentSummary } from '@snapflow/api-client';
import type { NewApplicationSource } from '#lib/features/applications/lib/new-application-source.ts';
import type { NewComposeSource } from '#lib/features/compose/lib/new-compose-source.ts';
import { TEMPLATE_PARAM } from '#lib/features/templates/lib/template-gallery.ts';
import { resolve } from '$app/paths';

export const PROJECT_ROUTE = '/(app)/(dashboard)/projects/[projectId]';
export const ENVIRONMENT_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/environments/[environmentId]';
export const PROJECT_VARIABLES_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/variables';
export const PROJECT_PLACEMENT_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/placement';
export const ENVIRONMENT_VARIABLES_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/environments/[environmentId]/variables';
export const NEW_SERVICE_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/environments/[environmentId]/new';
const NEW_DOCKER_IMAGE_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/environments/[environmentId]/new/docker-image';
const NEW_APPLICATION_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/environments/[environmentId]/new/application/[source]';
const NEW_COMPOSE_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/environments/[environmentId]/new/compose/[source]';
const NEW_DATABASE_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/environments/[environmentId]/new/database/[engine]';
export const NEW_TEMPLATE_ROUTE =
	'/(app)/(dashboard)/projects/[projectId]/environments/[environmentId]/new/template';

export function projectHref(projectId: string): string {
	return resolve(PROJECT_ROUTE, { projectId });
}

export function environmentHref(
	projectId: string,
	environmentId: string
): string {
	return resolve(ENVIRONMENT_ROUTE, { projectId, environmentId });
}

export function projectVariablesHref(projectId: string): string {
	return resolve(PROJECT_VARIABLES_ROUTE, { projectId });
}

export function projectPlacementHref(projectId: string): string {
	return resolve(PROJECT_PLACEMENT_ROUTE, { projectId });
}

export function environmentVariablesHref(
	projectId: string,
	environmentId: string
): string {
	return resolve(ENVIRONMENT_VARIABLES_ROUTE, { projectId, environmentId });
}

export function newServiceHref(
	projectId: string,
	environmentId: string
): string {
	return resolve(NEW_SERVICE_ROUTE, { projectId, environmentId });
}

export function newDockerImageHref(
	projectId: string,
	environmentId: string
): string {
	return resolve(NEW_DOCKER_IMAGE_ROUTE, { projectId, environmentId });
}

export function newApplicationHref(
	projectId: string,
	environmentId: string,
	source: NewApplicationSource
): string {
	return resolve(NEW_APPLICATION_ROUTE, { projectId, environmentId, source });
}

export function newComposeHref(
	projectId: string,
	environmentId: string,
	source: NewComposeSource
): string {
	return resolve(NEW_COMPOSE_ROUTE, { projectId, environmentId, source });
}

export function newDatabaseHref(
	projectId: string,
	environmentId: string,
	engine: DatabaseEngine
): string {
	return resolve(NEW_DATABASE_ROUTE, { projectId, environmentId, engine });
}

export function newTemplateHref(
	projectId: string,
	environmentId: string,
	templateId?: string
): string {
	const href = resolve(NEW_TEMPLATE_ROUTE, { projectId, environmentId });
	if (!templateId) return href;
	return `${href}?${new URLSearchParams({ [TEMPLATE_PARAM]: templateId })}`;
}

export function defaultEnvironment<
	TEnvironment extends Pick<EnvironmentSummary, 'isDefault'>,
>(environments: readonly TEnvironment[]): TEnvironment | undefined {
	return (
		environments.find((environment) => environment.isDefault) ?? environments[0]
	);
}
