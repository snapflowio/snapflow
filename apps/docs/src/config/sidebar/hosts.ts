/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECTION_GROUP } from '../sections';
import { type SidebarItem, sidebarGroup, sidebarPage } from './items';

export const HOSTS_SIDEBAR: SidebarItem = sidebarGroup(SECTION_GROUP.HOSTS, [
	sidebarGroup('Get started', [
		sidebarPage('hosts', 'Become a host'),
		sidebarPage('hosts/requirements', 'Requirements'),
		sidebarPage('hosts/quickstart', 'Add your machine'),
		sidebarPage('hosts/windows', 'Windows (beta)'),
	]),
	sidebarGroup('Your machine', [
		sidebarPage('hosts/status-and-doctor', 'Status and doctor'),
		sidebarPage('hosts/manage-machines', 'Manage machines'),
		sidebarPage('hosts/updates', 'Updates'),
		sidebarPage('hosts/gpu', 'GPU hosting'),
		sidebarPage('hosts/uninstall', 'Uninstall'),
	]),
	sidebarGroup('Listing and earnings', [
		sidebarPage('hosts/pricing', 'Prices'),
		sidebarPage('hosts/listing', 'Listing and availability'),
		sidebarPage('hosts/earnings', 'Earnings and payouts'),
		sidebarPage('hosts/profile', 'Host profile'),
	]),
	sidebarGroup('Trust and safety', [
		sidebarPage('hosts/trust-and-tiers', 'Trust and tiers'),
		sidebarPage('hosts/complaints', 'Complaints'),
	]),
	sidebarGroup('Reference', [
		sidebarPage('hosts/cli', 'CLI'),
		sidebarPage('hosts/troubleshooting', 'Troubleshooting'),
	]),
]);
