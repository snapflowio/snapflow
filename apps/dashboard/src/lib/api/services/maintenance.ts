/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type SaveServiceMaintenance,
	saveServiceMaintenance,
} from '@snapflow/api-client';
import {
	getServiceMaintenanceOptions,
	getServiceMaintenanceQueryKey,
} from '@snapflow/api-client/svelte-query';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';

export function serviceMaintenanceQueryOptions(serviceId: string) {
	return getServiceMaintenanceOptions({ path: { serviceId } });
}

export function saveServiceMaintenanceMutationOptions(serviceId: string) {
	return appMutationOptions({
		mutationFn: async (body: SaveServiceMaintenance) =>
			(await saveServiceMaintenance({ path: { serviceId }, body })).data,
		onSuccess: (maintenance, _body, _result, { client }) => {
			client.setQueryData(
				getServiceMaintenanceQueryKey({ path: { serviceId } }),
				maintenance
			);
		},
		meta: {
			success: 'Maintenance page saved',
			failure: 'Failed to save the maintenance page',
		},
	});
}
