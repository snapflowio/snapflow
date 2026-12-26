/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import Activity from '@lucide/svelte/icons/activity';
import Cpu from '@lucide/svelte/icons/cpu';
import EthernetPort from '@lucide/svelte/icons/ethernet-port';
import FolderTree from '@lucide/svelte/icons/folder-tree';
import GitFork from '@lucide/svelte/icons/git-fork';
import Globe from '@lucide/svelte/icons/globe';
import KeyRound from '@lucide/svelte/icons/key-round';
import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
import Monitor from '@lucide/svelte/icons/monitor';
import Network from '@lucide/svelte/icons/network';
import ScrollText from '@lucide/svelte/icons/scroll-text';
import ServerIcon from '@lucide/svelte/icons/server';
import SettingsIcon from '@lucide/svelte/icons/settings';
import Shield from '@lucide/svelte/icons/shield';
import SquareTerminal from '@lucide/svelte/icons/square-terminal';
import Variable from '@lucide/svelte/icons/variable';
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
	SandboxPage,
	sandboxPageHref,
	sandboxPageRoute,
} from './sandbox-routes.ts';

export const SANDBOX_PAGE_META: Readonly<
	Record<SandboxPage, ResourcePageMeta>
> = {
	[SandboxPage.Overview]: {
		label: 'Overview',
		description: 'Status, machine, size and cost.',
		icon: LayoutDashboard,
	},
	[SandboxPage.Logs]: {
		label: 'Logs',
		description: 'Output of the sandbox.',
		icon: ScrollText,
	},
	[SandboxPage.Metrics]: {
		label: 'Metrics',
		description: 'CPU, memory, network and disk of the sandbox.',
		icon: Activity,
	},
	[SandboxPage.Terminal]: {
		label: 'Terminal',
		description: 'A shell inside the running sandbox.',
		icon: SquareTerminal,
	},
	[SandboxPage.Files]: {
		label: 'Files',
		description: 'Files inside the running sandbox.',
		icon: FolderTree,
	},
	[SandboxPage.Desktop]: {
		label: 'Desktop',
		description: 'The graphical desktop of the running sandbox.',
		icon: Monitor,
	},
	[SandboxPage.General]: {
		label: 'General',
		description: 'Name, labels and lifecycle.',
		icon: SettingsIcon,
	},
	[SandboxPage.Environment]: {
		label: 'Variables',
		description: 'Environment variables and secrets of this sandbox.',
		icon: Variable,
	},
	[SandboxPage.Resources]: {
		label: 'Resources',
		description: 'Size of the sandbox.',
		icon: Cpu,
	},
	[SandboxPage.Placement]: {
		label: 'Placement',
		description: 'The machine this sandbox runs on.',
		icon: ServerIcon,
	},
	[SandboxPage.EnvironmentNetwork]: {
		label: 'Private network',
		description:
			'The private network to the services and databases of the environment.',
		icon: Network,
	},
	[SandboxPage.Domains]: {
		label: 'Domains',
		description:
			'Your own hostnames for this sandbox. Anyone who knows the address can open it, without signing in.',
		icon: Globe,
	},
	[SandboxPage.Ports]: {
		label: 'Ports and previews',
		description: 'Open a port of the sandbox, or close one that is open.',
		icon: EthernetPort,
	},
	[SandboxPage.SshAccess]: {
		label: 'SSH access',
		description:
			'A temporary command grants terminal access until it expires. A new one replaces your earlier one.',
		icon: KeyRound,
	},
	[SandboxPage.OutboundAccess]: {
		label: 'Outbound access',
		description: 'What the sandbox can reach on the internet.',
		icon: Shield,
	},
	[SandboxPage.Recovery]: {
		label: 'Snapshots and forks',
		description: 'Backups and copies of this sandbox.',
		icon: GitFork,
	},
};

const SANDBOX_NAVIGATION: readonly ResourceNavigationGroup<SandboxPage>[] = [
	{
		id: 'sandbox',
		label: null,
		pages: [
			SandboxPage.Overview,
			SandboxPage.Logs,
			SandboxPage.Metrics,
			SandboxPage.Terminal,
			SandboxPage.Files,
			SandboxPage.Desktop,
		],
	},
	{
		id: 'configuration',
		label: 'Configuration',
		pages: [
			SandboxPage.General,
			SandboxPage.Environment,
			SandboxPage.Resources,
			SandboxPage.Placement,
		],
	},
	{
		id: 'networking',
		label: 'Networking',
		pages: [
			SandboxPage.EnvironmentNetwork,
			SandboxPage.Domains,
			SandboxPage.Ports,
			SandboxPage.SshAccess,
			SandboxPage.OutboundAccess,
		],
	},
	{ id: 'recovery', label: 'Recovery', pages: [SandboxPage.Recovery] },
];

interface SandboxPaneOptions {
	sandboxId: string;
	routeId: string | null;
	canOpen: (page: SandboxPage) => boolean;
	hint: (page: SandboxPage) => SidebarHint | undefined;
}

export function sandboxPaneGroups({
	sandboxId,
	routeId,
	...options
}: SandboxPaneOptions): SidebarPaneGroup[] {
	return resourcePaneGroups({
		...options,
		navigation: SANDBOX_NAVIGATION,
		meta: SANDBOX_PAGE_META,
		isActive: (page) => sandboxPageRoute(page) === routeId,
		href: (page) => sandboxPageHref(sandboxId, page),
	});
}
