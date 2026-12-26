/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	deleteSshKey,
	deleteSshKnownHost,
	type SshKey,
	type SshKnownHost,
} from '@snapflow/api-client';
import {
	createSshKeyMutation,
	listSshKeysOptions,
	listSshKeysQueryKey,
	listSshKnownHostsOptions,
	listSshKnownHostsQueryKey,
	updateSshKeyMutation,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';

export function sshKeysQueryOptions() {
	return listSshKeysOptions();
}

export function createSshKeyMutationOptions() {
	return mutationOptions({
		...createSshKeyMutation(),
		meta: {
			invalidates: [listSshKeysQueryKey()],
			success: 'SSH key added',
			failure: 'Failed to add the SSH key',
		},
	});
}

export function updateSshKeyMutationOptions() {
	return mutationOptions({
		...updateSshKeyMutation(),
		meta: {
			invalidates: [listSshKeysQueryKey()],
			success: 'SSH key updated',
			failure: 'Failed to update the SSH key',
		},
	});
}

export function deleteSshKeyMutationOptions() {
	return mutationOptions({
		mutationFn: async (sshKey: SshKey) => {
			await deleteSshKey({ path: { sshKeyId: sshKey.id } });
			return sshKey;
		},
		meta: {
			invalidates: [listSshKeysQueryKey()],
			failure: 'Failed to delete the SSH key',
		},
	});
}

export function sshKnownHostsQueryOptions() {
	return listSshKnownHostsOptions();
}

export function deleteSshKnownHostMutationOptions() {
	return mutationOptions({
		mutationFn: async (knownHost: SshKnownHost) => {
			await deleteSshKnownHost({ path: { knownHostId: knownHost.id } });
			return knownHost;
		},
		meta: {
			invalidates: [listSshKnownHostsQueryKey()],
			failure: 'Failed to delete the known host',
		},
	});
}
