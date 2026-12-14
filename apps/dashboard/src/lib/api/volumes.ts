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
	listVolumes,
	type UpdateVolume,
	updateVolume,
	type Volume,
} from '@snapflow/api-client';
import {
	createVolumeMutation,
	listVolumesQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';
import { settleEach } from '#lib/api/client/settle-each.ts';

export interface VolumeChange {
	volume: Volume;
	body: UpdateVolume;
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
			invalidates: [listVolumesQueryKey()],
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
			invalidates: [listVolumesQueryKey()],
			success: 'Volume updated',
			failure: 'Failed to update volume',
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
			invalidates: [listVolumesQueryKey()],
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
			invalidates: [listVolumesQueryKey()],
			failure: 'Failed to delete volumes',
		},
	});
}
