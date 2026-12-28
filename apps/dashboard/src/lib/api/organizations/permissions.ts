/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getEffectivePermissions } from '@snapflow/api-client';
import { queryOptions } from '@tanstack/svelte-query';
import { organizationQueryKeys } from './query-keys.ts';

export function effectivePermissionsQueryOptions(organizationId: string) {
	return queryOptions({
		queryKey: organizationQueryKeys.permissions(organizationId),
		queryFn: async ({ signal }) =>
			(await getEffectivePermissions({ signal })).data,
		enabled: Boolean(organizationId),
	});
}
