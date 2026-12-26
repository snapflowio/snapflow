/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	deleteVolume,
	deleteVolumeOldDisk,
	listVolumes,
	restoreVolume,
	type UpdateVolume,
	updateVolume,
	type Volume,
} from '@snapflow/api-client';
import {
	createVolumeMutation,
	getServiceDataVolumeOptions,
	getServiceDataVolumeQueryKey,
	listVolumesQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions, type QueryKey } from '@tanstack/svelte-query';
import type { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';
import { settleEach } from '#lib/api/client/settle-each.ts';

export interface VolumeChange {
	volume: Volume;
	body: UpdateVolume;
}

export const VOLUME_QUERY_KEYS: readonly QueryKey[] = [
	listVolumesQueryKey(),
	operationQueryKey(getServiceDataVolumeQueryKey({ path: { serviceId: '' } })),
];

export function serviceDataVolumeQueryKey(serviceId: string): QueryKey {
	return getServiceDataVolumeQueryKey({ path: { serviceId } });
}

export function serviceDataVolumeQueryOptions(serviceId: string) {
	return getServiceDataVolumeOptions({ path: { serviceId } });
}

export function allVolumesQueryOptions() {
	return allPagesOptions(
		listVolumesQueryKey(),
		async (cursor, signal) =>
			(await listVolumes({ query: { cursor }, signal })).data
	);
}

export function createVolumeMutationOptions() {
	return mutationOptions({
		...createVolumeMutation(),
		meta: {
			invalidates: VOLUME_QUERY_KEYS,
			success: 'Volume created',
			failure: 'Failed to create volume',
		},
	});
}

export function updateVolumeMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ volume, body }: VolumeChange) =>
			(await updateVolume({ path: { volumeId: volume.id }, body })).data,
		meta: {
			invalidates: VOLUME_QUERY_KEYS,
			success: 'Volume updated',
			failure: 'Failed to update volume',
		},
	});
}

export function restoreVolumeMutationOptions(submission: IdempotentSubmission) {
	return mutationOptions({
		mutationFn: async ({ id: volumeId }: Volume) =>
			(
				await submission.send({ volumeId }, (headers) =>
					restoreVolume({ path: { volumeId }, headers })
				)
			).data,
		meta: {
			invalidates: VOLUME_QUERY_KEYS,
			success: 'The restore has started',
			failure: 'Failed to restore volume',
		},
	});
}

export function deleteVolumeOldDiskMutationOptions() {
	return mutationOptions({
		mutationFn: ({ id: volumeId }: Volume) =>
			deleteVolumeOldDisk({ path: { volumeId } }),
		meta: {
			invalidates: VOLUME_QUERY_KEYS,
			success: 'Old disk deleted',
			failure: 'Failed to delete the old disk',
		},
	});
}

export function deleteVolumeMutationOptions() {
	return mutationOptions({
		mutationFn: async (volume: Volume) => {
			await deleteVolume({ path: { volumeId: volume.id } });
			return volume;
		},
		meta: {
			invalidates: VOLUME_QUERY_KEYS,
			failure: 'Failed to delete volume',
		},
	});
}

export function bulkDeleteVolumesMutationOptions() {
	return mutationOptions({
		mutationFn: (volumes: readonly Volume[]) =>
			settleEach(volumes, (volume) =>
				deleteVolume({ path: { volumeId: volume.id } })
			),
		meta: {
			invalidates: VOLUME_QUERY_KEYS,
			failure: 'Failed to delete volumes',
		},
	});
}
