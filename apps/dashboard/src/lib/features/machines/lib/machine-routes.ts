/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { resolve } from '$app/paths';

const MACHINE_ROUTE = '/(app)/(dashboard)/machines/[machineId]';

export const MachinePage = {
	Overview: 'overview',
	Health: 'health',
	Software: 'software',
	Listing: 'listing',
	Trust: 'trust',
	Complaints: 'complaints',
	Settings: 'settings',
} as const;

export type MachinePage = (typeof MachinePage)[keyof typeof MachinePage];

const MACHINE_ROUTES = {
	[MachinePage.Overview]: MACHINE_ROUTE,
	[MachinePage.Health]: `${MACHINE_ROUTE}/health`,
	[MachinePage.Software]: `${MACHINE_ROUTE}/software`,
	[MachinePage.Listing]: `${MACHINE_ROUTE}/listing`,
	[MachinePage.Trust]: `${MACHINE_ROUTE}/trust`,
	[MachinePage.Complaints]: `${MACHINE_ROUTE}/complaints`,
	[MachinePage.Settings]: `${MACHINE_ROUTE}/settings`,
} as const satisfies Record<MachinePage, string>;

export function machinePageRoute(page: MachinePage): string {
	return MACHINE_ROUTES[page];
}

export function machinePageHref(machineId: string, page: MachinePage): string {
	return resolve(MACHINE_ROUTES[page], { machineId });
}

export function machineHref(machineId: string): string {
	return machinePageHref(machineId, MachinePage.Overview);
}
