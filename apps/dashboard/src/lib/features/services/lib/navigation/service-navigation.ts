/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import Activity from '@lucide/svelte/icons/activity';
import CalendarClock from '@lucide/svelte/icons/calendar-clock';
import Container from '@lucide/svelte/icons/container';
import CornerUpRight from '@lucide/svelte/icons/corner-up-right';
import Cpu from '@lucide/svelte/icons/cpu';
import DatabaseBackup from '@lucide/svelte/icons/database-backup';
import EthernetPort from '@lucide/svelte/icons/ethernet-port';
import FileDiff from '@lucide/svelte/icons/file-diff';
import FolderTree from '@lucide/svelte/icons/folder-tree';
import GitBranch from '@lucide/svelte/icons/git-branch';
import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
import Globe from '@lucide/svelte/icons/globe';
import HardDrive from '@lucide/svelte/icons/hard-drive';
import HardDriveUpload from '@lucide/svelte/icons/hard-drive-upload';
import HeartPulse from '@lucide/svelte/icons/heart-pulse';
import History from '@lucide/svelte/icons/history';
import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
import RadioTower from '@lucide/svelte/icons/radio-tower';
import ScrollText from '@lucide/svelte/icons/scroll-text';
import ServerIcon from '@lucide/svelte/icons/server';
import SettingsIcon from '@lucide/svelte/icons/settings';
import SquareStack from '@lucide/svelte/icons/square-stack';
import SquareTerminal from '@lucide/svelte/icons/square-terminal';
import Variable from '@lucide/svelte/icons/variable';
import { ServiceKind } from '@snapflow/api-client';
import { DEPLOYMENTS_RETAINED_PER_OWNER } from '@snapflow/schemas/deployment/constants/deployment.constants';
import type {
	SidebarHint,
	SidebarPaneGroup,
} from '#lib/components/page/sidebar-pane.svelte.ts';
import {
	type ResourceNavigationGroup,
	type ResourcePageMeta,
	resourcePaneGroups,
} from '#lib/components/resource/resource-navigation.ts';
import {
	type ServiceLocation,
	ServicePage,
	type ServicePageOf,
	servicePageHref,
	servicePageRoute,
} from './service-routes.ts';

const PAGE_META: Readonly<Record<ServicePage, ResourcePageMeta>> = {
	[ServicePage.Overview]: {
		label: 'Overview',
		description: 'Status, addresses and recent deployments.',
		icon: LayoutDashboard,
	},
	[ServicePage.Deployments]: {
		label: 'Deployments',
		description: `The last ${DEPLOYMENTS_RETAINED_PER_OWNER} deployments of this service.`,
		icon: SquareStack,
	},
	[ServicePage.Containers]: {
		label: 'Containers',
		description: 'Every container of the project that runs now.',
		icon: Container,
	},
	[ServicePage.Logs]: {
		label: 'Logs',
		description: 'Output of the containers, also from earlier versions.',
		icon: ScrollText,
	},
	[ServicePage.Metrics]: {
		label: 'Metrics',
		description: 'CPU, memory, network and disk use.',
		icon: Activity,
	},
	[ServicePage.Terminal]: {
		label: 'Terminal',
		description: 'A shell inside the running container.',
		icon: SquareTerminal,
	},
	[ServicePage.Files]: {
		label: 'Files',
		description: 'Files inside the running container.',
		icon: FolderTree,
	},
	[ServicePage.General]: {
		label: 'General',
		description: 'Name, source, build and start command.',
		icon: SettingsIcon,
	},
	[ServicePage.Patches]: {
		label: 'Patches',
		description:
			'Changes to your source files before each build. Previews build without them.',
		icon: FileDiff,
	},
	[ServicePage.Environment]: {
		label: 'Variables',
		description: 'Environment variables of this service.',
		icon: Variable,
	},
	[ServicePage.Storage]: {
		label: 'Storage',
		description: 'Volumes and files mounted into the container.',
		icon: HardDrive,
	},
	[ServicePage.Resources]: {
		label: 'Resources',
		description: 'Size, replicas and limits of the service.',
		icon: Cpu,
	},
	[ServicePage.HealthCheck]: {
		label: 'Health check',
		description: 'Check that the app responds, and choose when it restarts.',
		icon: HeartPulse,
	},
	[ServicePage.Placement]: {
		label: 'Placement',
		description: 'The machine and network this service runs on.',
		icon: ServerIcon,
	},
	[ServicePage.Rollback]: {
		label: 'Rollback',
		description: 'Go back to an earlier version.',
		icon: History,
	},
	[ServicePage.Domains]: {
		label: 'Domains',
		description: 'Addresses that send traffic to this service.',
		icon: Globe,
	},
	[ServicePage.Ports]: {
		label: 'Ports',
		description: 'TCP and UDP ports open to the internet.',
		icon: EthernetPort,
	},
	[ServicePage.Redirects]: {
		label: 'Redirects',
		description: 'Rules that send visitors to another URL.',
		icon: CornerUpRight,
	},
	[ServicePage.BasicAuth]: {
		label: 'Basic auth',
		description: 'Ask visitors for a username and password.',
		icon: LockKeyhole,
	},
	[ServicePage.ExternalAccess]: {
		label: 'External access',
		description: 'Reach this database from outside Snapflow.',
		icon: RadioTower,
	},
	[ServicePage.Backups]: {
		label: 'Backups',
		description: 'Database dumps uploaded to your own bucket.',
		icon: DatabaseBackup,
	},
	[ServicePage.VolumeBackups]: {
		label: 'Volume backups',
		description: 'Copies of a volume uploaded to your own bucket.',
		icon: HardDriveUpload,
	},
	[ServicePage.Schedules]: {
		label: 'Schedules',
		description: 'Commands that run in the container on a schedule.',
		icon: CalendarClock,
	},
	[ServicePage.AutoDeploy]: {
		label: 'Auto-deploy',
		description: 'Deploy when you push code or an image.',
		icon: GitBranch,
	},
	[ServicePage.Previews]: {
		label: 'Previews',
		description: 'A separate copy of this application for each pull request.',
		icon: GitPullRequest,
	},
};

const KIND_PAGE_DESCRIPTION: Readonly<
	Partial<Record<ServiceKind, Partial<Record<ServicePage, string>>>>
> = {
	[ServiceKind.Compose]: {
		[ServicePage.General]: 'Name and Compose file of the project.',
		[ServicePage.Patches]: 'Changes to your source files before each deploy.',
		[ServicePage.Environment]: 'Variables the Compose file can use.',
		[ServicePage.Storage]:
			'Volumes and files you add to the ones in the Compose file.',
		[ServicePage.Resources]: 'Size of the project.',
		[ServicePage.Terminal]: 'A shell inside one of the running containers.',
		[ServicePage.Files]: 'Files inside one of the running containers.',
		[ServicePage.Placement]: 'The machine and network this project runs on.',
		[ServicePage.AutoDeploy]: 'Deploy when you push code.',
		[ServicePage.Schedules]:
			'Commands that run in one of the containers on a schedule.',
	},
	[ServiceKind.Database]: {
		[ServicePage.Overview]: 'Status, connection and recent deployments.',
		[ServicePage.General]: 'Name, image, credentials and start arguments.',
		[ServicePage.Resources]: 'Size and limits of the database.',
		[ServicePage.HealthCheck]:
			'Check that the database responds, and choose when it restarts.',
	},
};

const SERVICE_NAVIGATION: {
	readonly [Kind in ServiceKind]: readonly ResourceNavigationGroup<
		ServicePageOf<Kind>
	>[];
} = {
	[ServiceKind.Application]: [
		{
			id: 'service',
			label: null,
			pages: [
				ServicePage.Overview,
				ServicePage.Deployments,
				ServicePage.Logs,
				ServicePage.Terminal,
				ServicePage.Files,
				ServicePage.Metrics,
			],
		},
		{
			id: 'configuration',
			label: 'Configuration',
			pages: [
				ServicePage.General,
				ServicePage.Patches,
				ServicePage.Environment,
				ServicePage.Storage,
				ServicePage.Resources,
				ServicePage.HealthCheck,
				ServicePage.Placement,
				ServicePage.Rollback,
			],
		},
		{
			id: 'networking',
			label: 'Networking',
			pages: [
				ServicePage.Domains,
				ServicePage.Ports,
				ServicePage.Redirects,
				ServicePage.BasicAuth,
			],
		},
		{
			id: 'automation',
			label: 'Automation',
			pages: [
				ServicePage.AutoDeploy,
				ServicePage.Previews,
				ServicePage.Schedules,
				ServicePage.VolumeBackups,
			],
		},
	],
	[ServiceKind.Compose]: [
		{
			id: 'service',
			label: null,
			pages: [
				ServicePage.Overview,
				ServicePage.Deployments,
				ServicePage.Containers,
				ServicePage.Logs,
				ServicePage.Terminal,
				ServicePage.Files,
				ServicePage.Metrics,
			],
		},
		{
			id: 'configuration',
			label: 'Configuration',
			pages: [
				ServicePage.General,
				ServicePage.Patches,
				ServicePage.Environment,
				ServicePage.Storage,
				ServicePage.Resources,
				ServicePage.Placement,
			],
		},
		{
			id: 'networking',
			label: 'Networking',
			pages: [ServicePage.Domains, ServicePage.Ports],
		},
		{
			id: 'automation',
			label: 'Automation',
			pages: [
				ServicePage.AutoDeploy,
				ServicePage.Schedules,
				ServicePage.Backups,
				ServicePage.VolumeBackups,
			],
		},
	],
	[ServiceKind.Database]: [
		{
			id: 'service',
			label: null,
			pages: [
				ServicePage.Overview,
				ServicePage.Deployments,
				ServicePage.Logs,
				ServicePage.Terminal,
				ServicePage.Files,
				ServicePage.Metrics,
			],
		},
		{
			id: 'configuration',
			label: 'Configuration',
			pages: [
				ServicePage.General,
				ServicePage.Environment,
				ServicePage.Storage,
				ServicePage.Resources,
				ServicePage.HealthCheck,
				ServicePage.Placement,
				ServicePage.Rollback,
			],
		},
		{
			id: 'networking',
			label: 'Networking',
			pages: [ServicePage.ExternalAccess],
		},
		{
			id: 'automation',
			label: 'Automation',
			pages: [ServicePage.Backups, ServicePage.VolumeBackups],
		},
	],
};

export function servicePageLabel(page: ServicePage): string {
	return PAGE_META[page].label;
}

export function servicePageDescription(
	kind: ServiceKind,
	page: ServicePage
): string {
	return KIND_PAGE_DESCRIPTION[kind]?.[page] ?? PAGE_META[page].description;
}

interface ServicePaneOptions {
	service: ServiceLocation;
	projectId: string;
	routeId: string | null;
	canOpen: (page: ServicePage) => boolean;
	hint: (page: ServicePage) => SidebarHint | undefined;
}

export function servicePaneGroups({
	service,
	projectId,
	routeId,
	canOpen,
	hint,
}: ServicePaneOptions): SidebarPaneGroup[] {
	const navigation: readonly ResourceNavigationGroup<ServicePage>[] =
		SERVICE_NAVIGATION[service.kind];
	return resourcePaneGroups({
		navigation,
		meta: PAGE_META,
		isActive: (page) => servicePageRoute(service.kind, page) === routeId,
		href: (page) => servicePageHref(service, projectId, page),
		canOpen,
		hint,
	});
}
