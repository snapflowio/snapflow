/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type ContainerRegistry, deleteRegistry } from '@snapflow/api-client';
import {
	createRegistryMutation,
	listRegistriesOptions,
	listRegistriesQueryKey,
	testRegistryMutation,
	testStoredRegistryMutation,
	updateRegistryMutation,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';

export function registriesQueryOptions() {
	return listRegistriesOptions();
}

export function createRegistryMutationOptions() {
	return mutationOptions({
		...createRegistryMutation(),
		meta: {
			invalidates: [listRegistriesQueryKey()],
			success: 'Registry created',
			failure: 'Failed to create registry',
		},
	});
}

export function updateRegistryMutationOptions() {
	return mutationOptions({
		...updateRegistryMutation(),
		meta: {
			invalidates: [listRegistriesQueryKey()],
			success: 'Registry updated',
			failure: 'Failed to update registry',
		},
	});
}

export function testRegistryMutationOptions() {
	return mutationOptions({
		...testRegistryMutation(),
		meta: {
			success: 'Registry login succeeded',
			failure: 'Registry login failed',
		},
	});
}

export function testStoredRegistryMutationOptions() {
	return mutationOptions({
		...testStoredRegistryMutation(),
		meta: {
			success: 'Registry login succeeded',
			failure: 'Registry login failed',
		},
	});
}

export function deleteRegistryMutationOptions() {
	return mutationOptions({
		mutationFn: async (registry: ContainerRegistry) => {
			await deleteRegistry({ path: { id: registry.id } });
			return registry;
		},
		meta: {
			invalidates: [listRegistriesQueryKey()],
			failure: 'Failed to delete registry',
		},
	});
}
