/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ServiceKind } from '@snapflow/api-client';
import { loadService } from '#lib/features/services/lib/navigation/load-service.ts';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ params, parent }) => {
	const { queryClient } = await parent();
	await loadService(queryClient, {
		serviceId: params.applicationId,
		environmentId: params.environmentId,
		kind: ServiceKind.Application,
	});
};
