/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	SidebarHint,
	SidebarPaneGroup,
} from '#lib/components/page/sidebar-pane.svelte.ts';
import {
	type ResourceNavigationGroup,
	type ResourcePageMeta,
	resourcePaneGroups,
} from '#lib/components/resource/resource-navigation.ts';
import Activity from '~icons/keyline-icons/activity-two-tone';
import Cpu from '~icons/keyline-icons/cpu-two-tone';
import EthernetPort from '~icons/keyline-icons/ethernet-port-two-tone';
import FolderTree from '~icons/keyline-icons/folder-tree-two-tone';
import GitFork from '~icons/keyline-icons/git-fork-two-tone';
import Globe from '~icons/keyline-icons/globe-two-tone';
import KeyRound from '~icons/keyline-icons/key-round-two-tone';
import LayoutDashboard from '~icons/keyline-icons/layout-dashboard-two-tone';
import Monitor from '~icons/keyline-icons/monitor-two-tone';
import Network from '~icons/keyline-icons/network-two-tone';
import Scroll from '~icons/keyline-icons/scroll-two-tone';
import ServerIcon from '~icons/keyline-icons/server-two-tone';
import SettingsIcon from '~icons/keyline-icons/settings-two-tone';
import Shield from '~icons/keyline-icons/shield-two-tone';
import SquareTerminal from '~icons/keyline-icons/square-terminal-two-tone';
import Variable from '~icons/keyline-icons/variable-two-tone';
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
		icon: Scroll,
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
