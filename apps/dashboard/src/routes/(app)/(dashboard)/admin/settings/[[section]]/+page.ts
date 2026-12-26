/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { error } from '@sveltejs/kit';
import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import {
	AdminSettingsPage,
	isAdminSettingsPage,
} from '#lib/features/admin/lib/settings/settings-pages.ts';
import type { PageLoad } from './$types';

const SECTION_NOT_FOUND = 'Settings page not found';

export const load: PageLoad = ({
	params: { section = AdminSettingsPage.General },
}) => {
	if (!isAdminSettingsPage(section))
		error(HttpStatus.NOT_FOUND, SECTION_NOT_FOUND);
	return { section };
};
