/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { error } from '@sveltejs/kit';
import { loadOrNotFound } from '#lib/api/client/load-or-not-found.ts';
import { environmentQueryOptions } from '#lib/api/environments.ts';
import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import type { LayoutLoad } from './$types';

const ENVIRONMENT_NOT_FOUND = 'Environment not found';

export const load: LayoutLoad = async ({ params, parent }) => {
	const { queryClient } = await parent();
	const environment = await loadOrNotFound(
		queryClient,
		environmentQueryOptions(params.environmentId),
		ENVIRONMENT_NOT_FOUND
	);
	if (environment && environment.projectId !== params.projectId) {
		error(HttpStatus.NOT_FOUND, ENVIRONMENT_NOT_FOUND);
	}
};
