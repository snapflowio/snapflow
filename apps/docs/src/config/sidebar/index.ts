/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CHANGELOG_SIDEBAR } from './changelog';
import { DOCS_SIDEBAR } from './docs';
import { HOSTS_SIDEBAR } from './hosts';
import type { Sidebar } from './items';
import { SDK_SIDEBAR } from './sdk';

export const SIDEBAR: Sidebar = [
	...DOCS_SIDEBAR,
	HOSTS_SIDEBAR,
	SDK_SIDEBAR,
	CHANGELOG_SIDEBAR,
];
