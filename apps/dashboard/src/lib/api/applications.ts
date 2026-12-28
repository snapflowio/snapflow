/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Application,
	type CreateApplication,
	cleanApplicationQueue,
	createApplication,
	createApplicationDropUpload,
	disconnectApplicationGitSource,
	type GitProviderType,
	refreshApplicationToken,
	type SaveApplicationBuild,
	type SaveApplicationEnvironment,
	type SaveDockerfileSource,
	type SaveDockerSource,
	type SaveDropSource,
	type SaveGitProviderSource,
	type SaveGitSource,
	saveApplicationBuild,
	saveApplicationDockerfileSource,
	saveApplicationDockerSource,
	saveApplicationDropSource,
	saveApplicationEnvironment,
	saveApplicationGitProviderSource,
	saveApplicationGitSource,
	type UpdateApplication,
	updateApplication,
} from '@snapflow/api-client';
import {
	getApplicationDeployWebhookOptions,
	getApplicationDeployWebhookQueryKey,
	getApplicationOptions,
	getApplicationQueryKey,
	listServicesQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	type MutationFunctionContext,
	mutationOptions,
} from '@tanstack/svelte-query';
import { hashFile } from '#lib/api/client/hash-file.ts';
import { uploadFile } from '#lib/api/client/upload-file.ts';
import { DEPLOYMENT_LIST_KEYS } from '#lib/api/deployments.ts';
import { repositoryTreeQueryKey } from '#lib/api/services/repository.ts';
import {
	SERVICE_LIST_KEYS,
	serviceChangesQueryKey,
	serviceQueryKey,
	serviceSaveOptions,
} from '#lib/api/services/services.ts';

export interface ApplicationChange {
	applicationId: string;
	body: UpdateApplication;
}

export interface GitProviderSourceChange {
	provider: GitProviderType;
	body: SaveGitProviderSource;
}

export interface DropSourceChange extends Pick<SaveDropSource, 'buildPath'> {
	archive: File | string;
	onProgress: (fraction: number) => void;
}

const SOURCE_META = {
	success: 'Source saved',
	failure: 'Failed to save the source',
} as const;

const gitSourceMeta = (applicationId: string) => ({
	...SOURCE_META,
	invalidates: [repositoryTreeQueryKey(applicationId)],
});

export function applicationQueryOptions(applicationId: string) {
	return getApplicationOptions({ path: { applicationId } });
}

function storeApplication(
	application: Application,
	{ client: queryClient }: MutationFunctionContext
): Promise<unknown> {
	queryClient.setQueryData(
		getApplicationQueryKey({ path: { applicationId: application.id } }),
		application
	);
	return Promise.all([
		queryClient.invalidateQueries({
			queryKey: serviceQueryKey(application.id),
		}),
		queryClient.invalidateQueries({
			queryKey: serviceChangesQueryKey(application.id),
		}),
	]);
}

const saveApplicationOptions = serviceSaveOptions(storeApplication);

export function createApplicationMutationOptions() {
	return mutationOptions({
		mutationFn: async (body: CreateApplication) =>
			(await createApplication({ body })).data,
		meta: {
			invalidates: SERVICE_LIST_KEYS,
			success: 'Service created',
			failure: 'Failed to create the service',
		},
	});
}

export function updateApplicationMutationOptions() {
	return saveApplicationOptions(
		({ applicationId, body }: ApplicationChange) =>
			updateApplication({ path: { applicationId }, body }),
		{
			invalidates: [listServicesQueryKey()],
			success: 'Application updated',
			failure: 'Failed to update the application',
		}
	);
}

export function deployWebhookQueryOptions(applicationId: string) {
	return getApplicationDeployWebhookOptions({ path: { applicationId } });
}

export function refreshDeployWebhookMutationOptions() {
	return mutationOptions({
		mutationFn: async (applicationId: string) =>
			(await refreshApplicationToken({ path: { applicationId } })).data,
		onSuccess: (webhook, applicationId, _result, { client }) => {
			client.setQueryData(
				getApplicationDeployWebhookQueryKey({ path: { applicationId } }),
				webhook
			);
		},
		meta: {
			success: 'Webhook URL replaced',
			failure: 'Failed to replace the webhook URL',
		},
	});
}

async function uploadDropArchive(
	applicationId: string,
	file: File,
	onProgress: (fraction: number) => void
): Promise<string> {
	const hash = await hashFile(file);
	const { data: upload } = await createApplicationDropUpload({
		path: { applicationId },
		body: { hash, sizeBytes: file.size },
	});
	await uploadFile({
		url: upload.url,
		contentType: upload.contentType,
		file,
		onProgress,
	});
	return hash;
}

export function saveDockerSourceMutationOptions(applicationId: string) {
	return saveApplicationOptions(
		(body: SaveDockerSource) =>
			saveApplicationDockerSource({ path: { applicationId }, body }),
		SOURCE_META
	);
}

export function saveDockerfileSourceMutationOptions(applicationId: string) {
	return saveApplicationOptions(
		(body: SaveDockerfileSource) =>
			saveApplicationDockerfileSource({ path: { applicationId }, body }),
		SOURCE_META
	);
}

export function saveGitSourceMutationOptions(applicationId: string) {
	return saveApplicationOptions(
		(body: SaveGitSource) =>
			saveApplicationGitSource({ path: { applicationId }, body }),
		gitSourceMeta(applicationId)
	);
}

export function saveGitProviderSourceMutationOptions(applicationId: string) {
	return saveApplicationOptions(
		({ provider, body }: GitProviderSourceChange) =>
			saveApplicationGitProviderSource({
				path: { applicationId, provider },
				body,
			}),
		gitSourceMeta(applicationId)
	);
}

export function saveDropSourceMutationOptions(applicationId: string) {
	return saveApplicationOptions(
		async ({ archive, buildPath, onProgress }: DropSourceChange) => {
			const hash =
				archive instanceof File
					? await uploadDropArchive(applicationId, archive, onProgress)
					: archive;
			return saveApplicationDropSource({
				path: { applicationId },
				body: { hash, buildPath },
			});
		},
		SOURCE_META
	);
}

export function disconnectGitSourceMutationOptions(applicationId: string) {
	return saveApplicationOptions(
		() => disconnectApplicationGitSource({ path: { applicationId } }),
		{
			success: 'Git repository disconnected',
			failure: 'Failed to disconnect the git repository',
		}
	);
}

export function saveApplicationBuildMutationOptions(applicationId: string) {
	return saveApplicationOptions(
		(body: SaveApplicationBuild) =>
			saveApplicationBuild({ path: { applicationId }, body }),
		{
			success: 'Build settings saved',
			failure: 'Failed to save the build settings',
		}
	);
}

export function saveApplicationEnvironmentMutationOptions(
	applicationId: string
) {
	return saveApplicationOptions(
		(body: SaveApplicationEnvironment) =>
			saveApplicationEnvironment({ path: { applicationId }, body }),
		{
			success: 'Environment saved',
			failure: 'Failed to save the environment',
		}
	);
}

export function cleanApplicationQueueMutationOptions() {
	return mutationOptions({
		mutationFn: (applicationId: string) =>
			cleanApplicationQueue({ path: { applicationId } }),
		meta: {
			invalidates: DEPLOYMENT_LIST_KEYS,
			success: 'Queued deployments cancelled',
			failure: 'Failed to cancel the queued deployments',
		},
	});
}
