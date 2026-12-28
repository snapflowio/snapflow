/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Compose,
	type CreateCompose,
	cleanComposeQueue,
	createCompose,
	disconnectComposeGitSource,
	type GitProviderType,
	listComposeServices,
	refreshComposeToken,
	type SaveComposeEnvironment,
	type SaveComposeFile,
	type SaveComposeGitProviderSource,
	type SaveComposeGitSource,
	saveComposeEnvironment,
	saveComposeFile,
	saveComposeGitProviderSource,
	saveComposeGitSource,
	type UpdateCompose,
	updateCompose,
} from '@snapflow/api-client';
import {
	getComposeDeployWebhookOptions,
	getComposeDeployWebhookQueryKey,
	getComposeOptions,
	getComposeQueryKey,
	getConvertedComposeOptions,
	listComposeDatabasesOptions,
	listComposeServicesOptions,
	listServicesQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	type MutationFunctionContext,
	mutationOptions,
} from '@tanstack/svelte-query';
import { DEPLOYMENT_LIST_KEYS } from '#lib/api/deployments.ts';
import { repositoryTreeQueryKey } from '#lib/api/services/repository.ts';
import {
	SERVICE_LIST_KEYS,
	serviceChangesQueryKey,
	serviceQueryKey,
	serviceSaveOptions,
} from '#lib/api/services/services.ts';

export interface ComposeChange {
	composeId: string;
	body: UpdateCompose;
}

export interface ComposeGitProviderSourceChange {
	provider: GitProviderType;
	body: SaveComposeGitProviderSource;
}

const SOURCE_META = {
	success: 'Source saved',
	failure: 'Failed to save the source',
} as const;

const gitSourceMeta = (composeId: string) => ({
	...SOURCE_META,
	invalidates: [repositoryTreeQueryKey(composeId)],
});

export function composeQueryOptions(composeId: string) {
	return getComposeOptions({ path: { composeId } });
}

export function convertedComposeQueryOptions(composeId: string) {
	return getConvertedComposeOptions({ path: { composeId } });
}

export function composeDatabasesQueryOptions(composeId: string) {
	return listComposeDatabasesOptions({ path: { composeId } });
}

export function composeServicesQueryOptions(composeId: string) {
	return listComposeServicesOptions({ path: { composeId } });
}

export function readLatestComposeServicesMutationOptions(composeId: string) {
	return mutationOptions({
		mutationFn: async () =>
			(
				await listComposeServices({
					path: { composeId },
					query: { latest: 'true' },
				})
			).data,
		onSuccess: (services, _variables, _result, { client }) => {
			client.setQueryData(
				composeServicesQueryOptions(composeId).queryKey,
				services
			);
		},
		meta: {
			success: 'Compose file read',
			failure: 'Failed to read the Compose file',
		},
	});
}

function storeCompose(
	compose: Compose,
	{ client }: MutationFunctionContext
): Promise<unknown> {
	client.setQueryData(
		getComposeQueryKey({ path: { composeId: compose.id } }),
		compose
	);
	return Promise.all([
		client.invalidateQueries({ queryKey: serviceQueryKey(compose.id) }),
		client.invalidateQueries({ queryKey: serviceChangesQueryKey(compose.id) }),
		client.invalidateQueries({
			queryKey: composeServicesQueryOptions(compose.id).queryKey,
		}),
	]);
}

const saveComposeOptions = serviceSaveOptions(storeCompose);

export function createComposeMutationOptions() {
	return mutationOptions({
		mutationFn: async (body: CreateCompose) =>
			(await createCompose({ body })).data,
		meta: {
			invalidates: SERVICE_LIST_KEYS,
			success: 'Service created',
			failure: 'Failed to create the service',
		},
	});
}

export function updateComposeMutationOptions() {
	return saveComposeOptions(
		({ composeId, body }: ComposeChange) =>
			updateCompose({ path: { composeId }, body }),
		{
			invalidates: [listServicesQueryKey()],
			success: 'Project updated',
			failure: 'Failed to update the project',
		}
	);
}

export function saveComposeFileMutationOptions(composeId: string) {
	return saveComposeOptions(
		(body: SaveComposeFile) => saveComposeFile({ path: { composeId }, body }),
		{
			success: 'Compose file saved',
			failure: 'Failed to save the Compose file',
		}
	);
}

export function saveComposeGitSourceMutationOptions(composeId: string) {
	return saveComposeOptions(
		(body: SaveComposeGitSource) =>
			saveComposeGitSource({ path: { composeId }, body }),
		gitSourceMeta(composeId)
	);
}

export function saveComposeGitProviderSourceMutationOptions(composeId: string) {
	return saveComposeOptions(
		({ provider, body }: ComposeGitProviderSourceChange) =>
			saveComposeGitProviderSource({ path: { composeId, provider }, body }),
		gitSourceMeta(composeId)
	);
}

export function disconnectComposeGitSourceMutationOptions(composeId: string) {
	return saveComposeOptions(
		() => disconnectComposeGitSource({ path: { composeId } }),
		{
			success: 'Git repository disconnected',
			failure: 'Failed to disconnect the git repository',
		}
	);
}

export function saveComposeEnvironmentMutationOptions(composeId: string) {
	return saveComposeOptions(
		(body: SaveComposeEnvironment) =>
			saveComposeEnvironment({ path: { composeId }, body }),
		{
			success: 'Environment saved',
			failure: 'Failed to save the environment',
		}
	);
}

export function composeDeployWebhookQueryOptions(composeId: string) {
	return getComposeDeployWebhookOptions({ path: { composeId } });
}

export function refreshComposeDeployWebhookMutationOptions() {
	return mutationOptions({
		mutationFn: async (composeId: string) =>
			(await refreshComposeToken({ path: { composeId } })).data,
		onSuccess: (webhook, composeId, _result, { client }) => {
			client.setQueryData(
				getComposeDeployWebhookQueryKey({ path: { composeId } }),
				webhook
			);
		},
		meta: {
			success: 'Webhook URL replaced',
			failure: 'Failed to replace the webhook URL',
		},
	});
}

export function cleanComposeQueueMutationOptions() {
	return mutationOptions({
		mutationFn: (composeId: string) =>
			cleanComposeQueue({ path: { composeId } }),
		meta: {
			invalidates: DEPLOYMENT_LIST_KEYS,
			success: 'Queued deployments cancelled',
			failure: 'Failed to cancel the queued deployments',
		},
	});
}
