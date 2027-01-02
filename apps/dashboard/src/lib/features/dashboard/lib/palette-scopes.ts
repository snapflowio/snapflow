/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	Machine,
	ProjectSummary,
	SandboxListItem,
	ServiceListItem,
	Snapshot,
} from '@snapflow/api-client';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import {
	type OrganizationAccess,
	SANDBOX_ACCESS,
	SNAPSHOT_ACCESS,
} from '#lib/features/organizations/lib/organization-permission.ts';
import { sandboxHref } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { serviceHref } from '#lib/features/services/lib/navigation/service-routes.ts';
import { SNAPSHOT_PANEL_PARAM } from '#lib/features/snapshots/lib/snapshots-list.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import { resolve } from '$app/paths';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import Folder from '~icons/keyline-icons/folder-two-tone';
import ImageIcon from '~icons/keyline-icons/image-two-tone';
import Layers from '~icons/keyline-icons/layers-two-tone';
import ServerIcon from '~icons/keyline-icons/server-two-tone';

export const PALETTE_SEARCH_LIMIT = 5;
const LABEL_SEPARATOR = ' · ';

export const PaletteScopeId = {
	Projects: 'projects',
	Services: 'services',
	Sandboxes: 'sandboxes',
	Machines: 'machines',
	Snapshots: 'snapshots',
} as const;

export type PaletteScopeId =
	(typeof PaletteScopeId)[keyof typeof PaletteScopeId];

export interface PaletteScope {
	id: PaletteScopeId;
	label: string;
	icon: IconComponent;
	placeholder: string;
	permission: OrganizationAccess;
}

export interface PaletteScopeItem {
	id: string;
	label: string;
	href: string;
	scope: PaletteScopeId;
}

export const PALETTE_SCOPES: Readonly<Record<PaletteScopeId, PaletteScope>> = {
	[PaletteScopeId.Projects]: {
		id: PaletteScopeId.Projects,
		label: 'Projects',
		icon: Folder,
		placeholder: 'Search projects by name or description',
		permission: { projects: ['read'] },
	},
	[PaletteScopeId.Services]: {
		id: PaletteScopeId.Services,
		label: 'Services',
		icon: Layers,
		placeholder: 'Search services by name or description',
		permission: { services: ['read'] },
	},
	[PaletteScopeId.Sandboxes]: {
		id: PaletteScopeId.Sandboxes,
		label: 'Sandboxes',
		icon: AppWindowTerminal,
		placeholder: 'Search sandboxes by name',
		permission: SANDBOX_ACCESS,
	},
	[PaletteScopeId.Machines]: {
		id: PaletteScopeId.Machines,
		label: 'Machines',
		icon: ServerIcon,
		placeholder: 'Search machines by name',
		permission: { machines: ['read'] },
	},
	[PaletteScopeId.Snapshots]: {
		id: PaletteScopeId.Snapshots,
		label: 'Snapshots',
		icon: ImageIcon,
		placeholder: 'Search snapshots by name',
		permission: SNAPSHOT_ACCESS,
	},
};

export function projectScopeItem(project: ProjectSummary): PaletteScopeItem {
	return {
		id: `project-${project.id}`,
		label: project.name,
		href: resolve('/(app)/(dashboard)/projects/[projectId]', {
			projectId: project.id,
		}),
		scope: PaletteScopeId.Projects,
	};
}

export function serviceScopeItem(service: ServiceListItem): PaletteScopeItem {
	return {
		id: `service-${service.id}`,
		label: [service.name, service.projectName, service.environmentName].join(
			LABEL_SEPARATOR
		),
		href: serviceHref(service, service.projectId),
		scope: PaletteScopeId.Services,
	};
}

export function sandboxScopeItem(sandbox: SandboxListItem): PaletteScopeItem {
	return {
		id: `sandbox-${sandbox.id}`,
		label: [sandbox.name, sandbox.project?.name, sandbox.environment?.name]
			.filter((name) => name !== undefined)
			.join(LABEL_SEPARATOR),
		href: sandboxHref(sandbox.id),
		scope: PaletteScopeId.Sandboxes,
	};
}

export function machineScopeItem(machine: Machine): PaletteScopeItem {
	return {
		id: `machine-${machine.id}`,
		label: machine.name,
		href: resolve('/(app)/(dashboard)/machines/[machineId]', {
			machineId: machine.id,
		}),
		scope: PaletteScopeId.Machines,
	};
}

export function snapshotScopeItem(snapshot: Snapshot): PaletteScopeItem {
	const search = new URLSearchParams({ [SNAPSHOT_PANEL_PARAM]: snapshot.id });
	return {
		id: `snapshot-${snapshot.id}`,
		label: snapshot.name,
		href: `${resolvePath(Path.SNAPSHOTS)}?${search}`,
		scope: PaletteScopeId.Snapshots,
	};
}

export const GLOBAL_PALETTE_SCOPE_IDS: readonly PaletteScopeId[] = [
	PaletteScopeId.Projects,
	PaletteScopeId.Services,
	PaletteScopeId.Sandboxes,
];

export function namedMatching<TItem extends { name: string }>(
	items: readonly TItem[],
	search: string
): TItem[] {
	return items
		.filter((item) => matchesSearch(search, [item.name]))
		.slice(0, PALETTE_SEARCH_LIMIT);
}
