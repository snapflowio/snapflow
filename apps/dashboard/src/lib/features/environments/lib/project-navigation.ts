/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EnvironmentSummary } from '@snapflow/api-client';
import {
	type SidebarHint,
	SidebarHintTone,
	type SidebarPaneGroup,
	type SidebarPaneItem,
} from '#lib/components/page/sidebar-pane.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import Layers from '~icons/keyline-icons/layers-two-tone';
import LayoutBento from '~icons/keyline-icons/layout-bento-two-tone';
import LayoutDashboard from '~icons/keyline-icons/layout-dashboard-two-tone';
import MapPin from '~icons/keyline-icons/map-pin-two-tone';
import Variable from '~icons/keyline-icons/variable-two-tone';
import {
	ENVIRONMENT_ROUTE,
	ENVIRONMENT_VARIABLES_ROUTE,
	environmentHref,
	environmentVariablesHref,
	NEW_TEMPLATE_ROUTE,
	newTemplateHref,
	PROJECT_PLACEMENT_ROUTE,
	PROJECT_ROUTE,
	PROJECT_VARIABLES_ROUTE,
	projectHref,
	projectPlacementHref,
	projectVariablesHref,
} from './environment-routes.ts';

const ENVIRONMENTS_GROUP_LABEL = 'Environments';
const OVERVIEW_LABEL = 'Overview';
const VARIABLES_LABEL = 'Variables';
const PLACEMENT_LABEL = 'Placement';

type PaneEnvironment = Pick<
	EnvironmentSummary,
	'id' | 'projectId' | 'name' | 'serviceCount'
>;

function serviceCountHint(count: number): SidebarHint | undefined {
	if (count === 0) return undefined;
	return {
		tone: SidebarHintTone.Count,
		value: count,
		label: pluralize(count, 'service'),
	};
}

function overviewItem(href: string, active: boolean): SidebarPaneItem {
	return {
		id: 'overview',
		label: OVERVIEW_LABEL,
		icon: LayoutDashboard,
		href,
		active,
	};
}

function variablesItem(href: string, active: boolean): SidebarPaneItem {
	return {
		id: 'variables',
		label: VARIABLES_LABEL,
		icon: Variable,
		href,
		active,
	};
}

function placementItem(href: string, active: boolean): SidebarPaneItem {
	return {
		id: 'placement',
		label: PLACEMENT_LABEL,
		icon: MapPin,
		href,
		active,
	};
}

function environmentItem(environment: PaneEnvironment): SidebarPaneItem {
	return {
		id: environment.id,
		label: environment.name,
		icon: Layers,
		href: environmentHref(environment.projectId, environment.id),
		active: false,
		hint: serviceCountHint(environment.serviceCount),
	};
}

function environmentsGroup(
	environments: readonly PaneEnvironment[]
): SidebarPaneGroup[] {
	if (environments.length === 0) return [];
	return [
		{
			id: 'environments',
			label: ENVIRONMENTS_GROUP_LABEL,
			items: environments.map(environmentItem),
		},
	];
}

interface ProjectPaneOptions {
	projectId: string;
	routeId: string | null;
	environments: readonly PaneEnvironment[];
	canReadVariables: boolean;
}

export function projectPaneGroups({
	projectId,
	routeId,
	environments,
	canReadVariables,
}: ProjectPaneOptions): SidebarPaneGroup[] {
	const items = [
		overviewItem(projectHref(projectId), routeId === PROJECT_ROUTE),
	];
	if (canReadVariables) {
		items.push(
			variablesItem(
				projectVariablesHref(projectId),
				routeId === PROJECT_VARIABLES_ROUTE
			)
		);
	}
	items.push(
		placementItem(
			projectPlacementHref(projectId),
			routeId === PROJECT_PLACEMENT_ROUTE
		)
	);
	return [
		{
			id: 'project',
			label: null,
			items,
		},
		...environmentsGroup(environments),
	];
}

interface EnvironmentPaneOptions {
	projectId: string;
	environmentId: string;
	routeId: string | null;
	environments: readonly PaneEnvironment[];
	canCreate: boolean;
	canBrowseTemplates: boolean;
	canReadVariables: boolean;
}

export function environmentPaneGroups({
	projectId,
	environmentId,
	routeId,
	environments,
	canCreate,
	canBrowseTemplates,
	canReadVariables,
}: EnvironmentPaneOptions): SidebarPaneGroup[] {
	const items: SidebarPaneItem[] = [
		overviewItem(
			environmentHref(projectId, environmentId),
			routeId === ENVIRONMENT_ROUTE
		),
	];
	if (canReadVariables) {
		items.push(
			variablesItem(
				environmentVariablesHref(projectId, environmentId),
				routeId === ENVIRONMENT_VARIABLES_ROUTE
			)
		);
	}
	if (canCreate && canBrowseTemplates) {
		items.push({
			id: 'templates',
			label: 'Templates',
			icon: LayoutBento,
			href: newTemplateHref(projectId, environmentId),
			active: routeId === NEW_TEMPLATE_ROUTE,
		});
	}
	return [
		{ id: 'environment', label: null, items },
		...environmentsGroup(environments.filter(({ id }) => id !== environmentId)),
	];
}
