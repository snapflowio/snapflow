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

export const CHANGELOG_SIDEBAR: SidebarItem = sidebarGroup(
	SECTION_GROUP.CHANGELOG,
	[sidebarPage('changelog', 'Changelog')]
);
