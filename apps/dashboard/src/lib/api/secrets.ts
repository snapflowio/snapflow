/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createSecret,
	createSecretVersion,
	deleteSecret,
	listSecrets,
	listSecretVersions,
	replaceSandboxSecretBindings,
	revokeSecretVersion,
	type SandboxSecretBindingSet,
	type Secret,
	type SecretBinding,
	type SecretVersion,
	type UpdateSecret,
	updateSecret,
} from '@snapflow/api-client';
import {
	getSandboxSecretBindingsOptions,
	getSandboxSecretBindingsQueryKey,
	listSecretsQueryKey,
	listSecretVersionsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import {
	type IdempotentSubmission,
	ifMatchHeaders,
} from '#lib/api/client/api-client.ts';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';
import { sandboxQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';

const SECRET_VERSION_LISTS_KEY = operationQueryKey(
	listSecretVersionsQueryKey({ path: { secretId: '' } })
);

export interface SecretDraft {
	description: string;
	name: string;
	value: string;
}

export interface SecretRotation {
	secret: Secret;
	value: string;
}

export interface SecretVersionRevocation {
	secret: Secret;
	version: SecretVersion;
}

export function updateSecretMutationOptions(secret: Secret) {
	return mutationOptions({
		mutationFn: (body: UpdateSecret) =>
			updateSecret({
				path: { secretId: secret.id },
				body,
				headers: ifMatchHeaders(secret.resourceVersion),
			}),
		meta: {
			invalidates: [listSecretsQueryKey()],
			success: 'Secret updated',
			failure: 'Failed to update secret',
		},
	});
}

export function allSecretsQueryOptions() {
	return allPagesOptions(
		listSecretsQueryKey(),
		async (cursor, signal) =>
			(await listSecrets({ query: { cursor }, signal })).data
	);
}

export function secretVersionsQueryOptions(secretId: string) {
	const path = { secretId };
	return allPagesOptions(
		listSecretVersionsQueryKey({ path }),
		async (cursor, signal) =>
			(await listSecretVersions({ path, query: { cursor }, signal })).data
	);
}

export function sandboxSecretBindingsQueryOptions(sandboxId: string) {
	return getSandboxSecretBindingsOptions({ path: { sandboxId } });
}

export function replaceSandboxSecretBindingsMutationOptions(
	submission: IdempotentSubmission
) {
	return mutationOptions({
		mutationFn: async ({
			sandboxId,
			resourceVersion,
			bindings,
		}: Pick<SandboxSecretBindingSet, 'sandboxId' | 'resourceVersion'> & {
			bindings: SecretBinding[];
		}) => {
			const request = { path: { sandboxId }, body: { bindings } };
			const { data } = await submission.send(
				{ ...request, resourceVersion },
				(headers) =>
					replaceSandboxSecretBindings({
						...request,
						headers: { ...headers, ...ifMatchHeaders(resourceVersion) },
					})
			);
			return data;
		},
		onSuccess: async (data, { sandboxId }, _result, { client }) => {
			client.setQueryData(
				getSandboxSecretBindingsQueryKey({ path: { sandboxId } }),
				data
			);
			await client.invalidateQueries({
				queryKey: sandboxQueryOptions(sandboxId).queryKey,
			});
		},
		meta: {
			success: 'Secret variables updated',
			failure: 'Failed to update the secret variables',
		},
	});
}

export function createSecretMutationOptions(submission: IdempotentSubmission) {
	return mutationOptions({
		mutationFn: ({ description, name, value }: SecretDraft) => {
			const body = {
				name: name.trim(),
				description: description.trim() || undefined,
				value,
			};
			return submission.send(body, (headers) =>
				createSecret({ body, headers })
			);
		},
		meta: {
			invalidates: [listSecretsQueryKey()],
			success: 'Secret created',
			failure: 'Failed to create secret',
		},
	});
}

export function rotateSecretMutationOptions(submission: IdempotentSubmission) {
	return mutationOptions({
		mutationFn: ({ secret, value }: SecretRotation) => {
			const request = { path: { secretId: secret.id }, body: { value } };
			return submission.send(request, (headers) =>
				createSecretVersion({ ...request, headers })
			);
		},
		meta: {
			invalidates: [listSecretsQueryKey(), SECRET_VERSION_LISTS_KEY],
			success: 'New version created',
			failure: 'Failed to rotate secret',
		},
	});
}

export function revokeSecretVersionMutationOptions() {
	return mutationOptions({
		mutationFn: ({ secret, version }: SecretVersionRevocation) =>
			revokeSecretVersion({
				path: { secretId: secret.id, version: version.version },
				headers: ifMatchHeaders(secret.resourceVersion),
			}),
		meta: {
			invalidates: [listSecretsQueryKey(), SECRET_VERSION_LISTS_KEY],
			success: 'Version revoked',
			failure: 'Failed to revoke the version',
		},
	});
}

export function deleteSecretMutationOptions() {
	return mutationOptions({
		mutationFn: (secret: Secret) =>
			deleteSecret({
				path: { secretId: secret.id },
				headers: ifMatchHeaders(secret.resourceVersion),
			}),
		meta: {
			invalidates: [listSecretsQueryKey()],
			success: 'Secret deleted',
			failure: 'Failed to delete secret',
		},
	});
}
