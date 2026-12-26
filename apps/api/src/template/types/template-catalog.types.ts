/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Blueprint } from '@snapflow/templates';

export interface CatalogLogo {
	path: string;
	url: string;
	contentType: string;
}

export interface CatalogTemplate {
	blueprint: Blueprint;
	services: string[];
	logo: CatalogLogo;
	logoDark: CatalogLogo | null;
	searchText: string;
}
