/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Destination, deleteDestination } from '@snapflow/api-client';
import {
	createDestinationMutation,
	getDestinationEncryptionKeyOptions,
	listDestinationFilesOptions,
	listDestinationsOptions,
	listDestinationsQueryKey,
	testDestinationMutation,
	testStoredDestinationMutation,
	updateDestinationMutation,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';

export interface DestinationDeletion {
	destination: Destination;
	abandonFileDeletion: boolean;
}

const TEST_META = {
	success: 'Snapflow can write to the bucket',
	failure: 'The connection test failed',
} as const;

export function destinationsQueryOptions() {
	return listDestinationsOptions();
}

export function destinationFilesQueryOptions(
	destinationId: string,
	search: string
) {
	return listDestinationFilesOptions({
		path: { destinationId },
		query: { search },
	});
}

export function destinationEncryptionKeyQueryOptions(destinationId: string) {
	return {
		...getDestinationEncryptionKeyOptions({ path: { destinationId } }),
		gcTime: 0,
		staleTime: 0,
	};
}

export function createDestinationMutationOptions() {
	return mutationOptions({
		...createDestinationMutation(),
		meta: {
			invalidates: [listDestinationsQueryKey()],
			success: 'Destination created',
			failure: 'Failed to create the destination',
		},
	});
}

export function updateDestinationMutationOptions() {
	return mutationOptions({
		...updateDestinationMutation(),
		meta: {
			invalidates: [listDestinationsQueryKey()],
			success: 'Destination updated',
			failure: 'Failed to update the destination',
		},
	});
}

export function testDestinationMutationOptions() {
	return mutationOptions({ ...testDestinationMutation(), meta: TEST_META });
}

export function testStoredDestinationMutationOptions() {
	return mutationOptions({
		...testStoredDestinationMutation(),
		meta: TEST_META,
	});
}

export function deleteDestinationMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			destination,
			abandonFileDeletion,
		}: DestinationDeletion) => {
			await deleteDestination({
				path: { destinationId: destination.id },
				query: { abandonFileDeletion: String(abandonFileDeletion) },
			});
			return destination;
		},
		meta: {
			invalidates: [listDestinationsQueryKey()],
			failure: 'Failed to delete the destination',
		},
	});
}
