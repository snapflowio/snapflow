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
	environmentQueryOptions,
	environmentsQueryOptions,
} from '#lib/api/environments.ts';
import { projectQueryOptions } from '#lib/api/projects.ts';
import { useSidebarPane } from '#lib/components/page/sidebar-pane.svelte.ts';
import { projectHref } from '#lib/features/environments/lib/environment-routes.ts';
import {
	environmentPaneGroups,
	projectPaneGroups,
} from '#lib/features/environments/lib/project-navigation.ts';
import type { OrganizationPermission } from '#lib/features/organizations/lib/organization-permission.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { TEMPLATE_READ_PERMISSION } from '#lib/features/templates/lib/template-gallery.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { page } from '$app/state';

const PROJECT_LABEL = 'Project';
const ENVIRONMENT_LABEL = 'Environment';
const PROJECTS_BACK = { label: 'Projects', href: resolvePath(Path.PROJECTS) };

const ENV_READ_PERMISSION: OrganizationPermission = { env_vars: ['read'] };

interface ProjectPaneArgs {
	projectId: string;
}

interface EnvironmentPaneArgs extends ProjectPaneArgs {
	environmentId: string;
}

export function useProjectPane(args: () => ProjectPaneArgs): void {
	const permission = getOrganizationPermission();
	const projectQuery = createQuery(() => projectQueryOptions(args().projectId));
	const environmentsQuery = createQuery(() =>
		environmentsQueryOptions(args().projectId)
	);
	useSidebarPane(() =>
		projectQuery.isLoadingError
			? null
			: {
					label: projectQuery.data?.name ?? PROJECT_LABEL,
					back: PROJECTS_BACK,
					groups: projectPaneGroups({
						projectId: args().projectId,
						routeId: page.route.id,
						environments: environmentsQuery.data ?? [],
						canReadVariables: permission.can(ENV_READ_PERMISSION),
					}),
				}
	);
}

export function useEnvironmentPane(args: () => EnvironmentPaneArgs): void {
	const permission = getOrganizationPermission();
	const projectQuery = createQuery(() => projectQueryOptions(args().projectId));
	const environmentQuery = createQuery(() =>
		environmentQueryOptions(args().environmentId)
	);
	const environmentsQuery = createQuery(() =>
		environmentsQueryOptions(args().projectId)
	);
	useSidebarPane(() => {
		if (environmentQuery.isLoadingError) return null;
		const { projectId, environmentId } = args();
		return {
			label: environmentQuery.data?.name ?? ENVIRONMENT_LABEL,
			back: {
				label: projectQuery.data?.name ?? PROJECT_LABEL,
				href: projectHref(projectId),
			},
			groups: environmentPaneGroups({
				projectId,
				environmentId,
				routeId: page.route.id,
				environments: environmentsQuery.data ?? [],
				canCreate: permission.can({ services: ['write'] }),
				canBrowseTemplates: permission.can(TEMPLATE_READ_PERMISSION),
				canReadVariables: permission.can(ENV_READ_PERMISSION),
			}),
		};
	});
}
