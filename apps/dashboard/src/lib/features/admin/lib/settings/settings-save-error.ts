/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { QueryClient } from '@tanstack/svelte-query';
import {
	isSettingsVersionConflict,
	reloadAdminSettings,
} from '#lib/api/admin/platform-settings.ts';
import { showApiError } from '#lib/api/errors/show-api-error.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';

export async function handleSettingsSaveError(
	queryClient: QueryClient,
	error: Error
): Promise<void> {
	if (!isSettingsVersionConflict(error)) {
		showApiError(error, 'Failed to save settings');
		return;
	}
	await reloadAdminSettings(queryClient);
	toast.error('Settings changed elsewhere', {
		description:
			'Another administrator saved first. The latest settings were loaded; review them and save again.',
	});
}
