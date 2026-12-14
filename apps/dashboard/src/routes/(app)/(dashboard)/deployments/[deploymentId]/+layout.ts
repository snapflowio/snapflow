/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { loadOrNotFound } from '#lib/api/client/load-or-not-found.ts';
import { templateDeploymentQueryOptions } from '#lib/api/templates.ts';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ params, parent }) => {
	const { queryClient } = await parent();
	await loadOrNotFound(
		queryClient,
		templateDeploymentQueryOptions(params.deploymentId),
		'Deployment not found'
	);
};
