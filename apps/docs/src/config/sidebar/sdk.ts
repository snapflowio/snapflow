/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { typeDocSidebarGroup } from 'starlight-typedoc';
import { SECTION_GROUP } from '../sections';
import { type SidebarItem, sidebarGroup, sidebarPage } from './items';

export const SDK_SIDEBAR: SidebarItem = sidebarGroup(SECTION_GROUP.SDK, [
	sidebarGroup('Get started', [
		sidebarPage('sdk', 'Overview'),
		sidebarPage('sdk/authentication', 'Authentication'),
		sidebarPage('sdk/handles', 'Handles and collections'),
		sidebarPage('sdk/pagination', 'Pagination'),
		sidebarPage('sdk/waiting-and-cancellation', 'Waiting and cancellation'),
	]),
	sidebarGroup('Apps', [
		sidebarPage('sdk/projects', 'Projects and environments'),
		sidebarPage('sdk/services', 'Services'),
		sidebarPage('sdk/deployments', 'Deployments'),
	]),
	sidebarGroup('Sandboxes', [
		sidebarPage('sdk/sandboxes', 'Sandboxes'),
		sidebarPage('sdk/process', 'Process'),
		sidebarPage('sdk/files', 'Files'),
		sidebarPage('sdk/git-and-code', 'Git and code'),
		sidebarPage('sdk/computer-use', 'Computer use'),
		sidebarPage('sdk/snapshots', 'Snapshots'),
		sidebarPage('sdk/storage-and-secrets', 'Storage and secrets'),
	]),
	sidebarGroup('Account and billing', [
		sidebarPage('sdk/account', 'Account'),
		sidebarPage('sdk/webhooks', 'Webhooks'),
		sidebarPage('sdk/marketplace', 'Marketplace'),
		sidebarPage('sdk/billing-and-settlement', 'Billing and settlement'),
	]),
	sidebarGroup('Reference', [
		sidebarPage('sdk/client', 'Snapflow client'),
		sidebarPage('troubleshooting/errors', 'Errors'),
		typeDocSidebarGroup,
	]),
]);
