/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const AdminSettingsPage = {
	General: 'general',
	Marketplace: 'marketplace',
	Network: 'network',
	Machines: 'machines',
	Operations: 'operations',
} as const;

export type AdminSettingsPage =
	(typeof AdminSettingsPage)[keyof typeof AdminSettingsPage];

export const ADMIN_SETTINGS_TITLES: Readonly<
	Record<AdminSettingsPage, string>
> = {
	[AdminSettingsPage.General]: 'General',
	[AdminSettingsPage.Marketplace]: 'Marketplace',
	[AdminSettingsPage.Network]: 'Network',
	[AdminSettingsPage.Machines]: 'Machine policy',
	[AdminSettingsPage.Operations]: 'Operations',
};

const ADMIN_SETTINGS_PAGES: ReadonlySet<string> = new Set(
	Object.values(AdminSettingsPage)
);

export function isAdminSettingsPage(value: string): value is AdminSettingsPage {
	return ADMIN_SETTINGS_PAGES.has(value);
}
