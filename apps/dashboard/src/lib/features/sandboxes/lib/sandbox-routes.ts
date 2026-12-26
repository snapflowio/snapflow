/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Path, resolvePath } from '#lib/routing/paths.ts';
import { resolve } from '$app/paths';

const SANDBOX_ROUTE = '/(app)/(dashboard)/sandboxes/[sandboxId]';

export const SandboxPage = {
	Overview: 'overview',
	Logs: 'logs',
	Metrics: 'metrics',
	Terminal: 'terminal',
	Files: 'files',
	Desktop: 'desktop',
	General: 'general',
	Environment: 'environment',
	Resources: 'resources',
	Placement: 'placement',
	EnvironmentNetwork: 'environment-network',
	Domains: 'domains',
	Ports: 'ports',
	SshAccess: 'ssh-access',
	OutboundAccess: 'outbound-access',
	Recovery: 'recovery',
} as const;

export type SandboxPage = (typeof SandboxPage)[keyof typeof SandboxPage];

const SANDBOX_ROUTES = {
	[SandboxPage.Overview]: SANDBOX_ROUTE,
	[SandboxPage.Logs]: `${SANDBOX_ROUTE}/logs`,
	[SandboxPage.Metrics]: `${SANDBOX_ROUTE}/metrics`,
	[SandboxPage.Terminal]: `${SANDBOX_ROUTE}/terminal`,
	[SandboxPage.Files]: `${SANDBOX_ROUTE}/files`,
	[SandboxPage.Desktop]: `${SANDBOX_ROUTE}/desktop`,
	[SandboxPage.General]: `${SANDBOX_ROUTE}/general`,
	[SandboxPage.Environment]: `${SANDBOX_ROUTE}/environment`,
	[SandboxPage.Resources]: `${SANDBOX_ROUTE}/resources`,
	[SandboxPage.Placement]: `${SANDBOX_ROUTE}/placement`,
	[SandboxPage.EnvironmentNetwork]: `${SANDBOX_ROUTE}/environment-network`,
	[SandboxPage.Domains]: `${SANDBOX_ROUTE}/domains`,
	[SandboxPage.Ports]: `${SANDBOX_ROUTE}/ports`,
	[SandboxPage.SshAccess]: `${SANDBOX_ROUTE}/ssh-access`,
	[SandboxPage.OutboundAccess]: `${SANDBOX_ROUTE}/outbound-access`,
	[SandboxPage.Recovery]: `${SANDBOX_ROUTE}/recovery`,
} as const satisfies Record<SandboxPage, string>;

export function sandboxPageRoute(page: SandboxPage): string {
	return SANDBOX_ROUTES[page];
}

export function sandboxPageHref(sandboxId: string, page: SandboxPage): string {
	return resolve(SANDBOX_ROUTES[page], { sandboxId });
}

export function sandboxHref(sandboxId: string): string {
	return sandboxPageHref(sandboxId, SandboxPage.Overview);
}

interface SandboxListLink {
	project: string;
	environment: string;
}

export function environmentSandboxesHref(link: SandboxListLink): string {
	return `${resolvePath(Path.SANDBOXES)}?${new URLSearchParams({ ...link })}`;
}

export function newEnvironmentSandboxHref(link: SandboxListLink): string {
	return `${resolvePath(Path.SANDBOXES)}?${new URLSearchParams({ ...link, create: String(true) })}`;
}
