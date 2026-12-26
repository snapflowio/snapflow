/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateServiceMount,
	createServiceMount,
	deleteMount,
	type GrowServiceDataVolume,
	growServiceDataVolume,
	type ServiceMount,
	type UpdateServiceMount,
	updateMount,
} from '@snapflow/api-client';
import {
	listServiceMountsOptions,
	listServiceMountsQueryKey,
	listServiceVolumesOptions,
	listServiceVolumesQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	type MutationFunctionContext,
	mutationOptions,
	type QueryKey,
} from '@tanstack/svelte-query';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { DEPLOYMENT_LIST_KEYS } from '#lib/api/deployments.ts';
import {
	serviceChangesQueryKey,
	serviceKindQueryKeys,
} from '#lib/api/services/services.ts';
import { VOLUME_QUERY_KEYS } from '#lib/api/volumes.ts';

export interface ServiceMountChange {
	mount: ServiceMount;
	body: UpdateServiceMount;
}

export function serviceMountsQueryKey(serviceId: string): QueryKey {
	return listServiceMountsQueryKey({ path: { serviceId } });
}

export function serviceMountsQueryOptions(serviceId: string) {
	return listServiceMountsOptions({ path: { serviceId } });
}

export function serviceVolumesQueryOptions(serviceId: string) {
	return listServiceVolumesOptions({ path: { serviceId } });
}

function refreshMounts(
	serviceId: string,
	{ client }: MutationFunctionContext
): Promise<unknown> {
	return Promise.all([
		client.invalidateQueries({ queryKey: serviceMountsQueryKey(serviceId) }),
		client.invalidateQueries({
			queryKey: listServiceVolumesQueryKey({ path: { serviceId } }),
		}),
		client.invalidateQueries({ queryKey: serviceChangesQueryKey(serviceId) }),
	]);
}

export function createServiceMountMutationOptions(serviceId: string) {
	return mutationOptions({
		mutationFn: async (body: CreateServiceMount) =>
			(await createServiceMount({ path: { serviceId }, body })).data,
		onSuccess: (_created, _body, _result, context) =>
			refreshMounts(serviceId, context),
		meta: {
			success: 'Mount created',
			failure: 'Failed to create the mount',
		},
	});
}

export function updateServiceMountMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ mount, body }: ServiceMountChange) =>
			(await updateMount({ path: { mountId: mount.id }, body })).data,
		onSuccess: ({ serviceId }, _change, _result, context) =>
			refreshMounts(serviceId, context),
		meta: {
			success: 'Mount updated',
			failure: 'Failed to update the mount',
		},
	});
}

export function deleteServiceMountMutationOptions() {
	return mutationOptions({
		mutationFn: async (mount: ServiceMount) => {
			await deleteMount({ path: { mountId: mount.id } });
			return mount;
		},
		onSuccess: ({ serviceId }, _mount, _result, context) =>
			refreshMounts(serviceId, context),
		meta: {
			success: 'Mount deleted',
			failure: 'Failed to delete the mount',
		},
	});
}

export function growServiceDataVolumeMutationOptions(serviceId: string) {
	return appMutationOptions({
		mutationFn: async (body: GrowServiceDataVolume) =>
			(await growServiceDataVolume({ path: { serviceId }, body })).data,
		meta: {
			invalidates: [
				...DEPLOYMENT_LIST_KEYS,
				...serviceKindQueryKeys(serviceId),
				...VOLUME_QUERY_KEYS,
			],
			success: ({ deployment }) =>
				deployment ? 'Deployment queued' : 'Data volume size saved',
			failure: 'Failed to grow the data volume',
		},
	});
}
