/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createFolder,
	deleteFile,
	getFileInfo,
	listFiles,
	moveFile,
	type SetFilePermissionsData,
	setFilePermissions,
	uploadFile,
} from '@snapflow/toolbox-api-client';
import { mutationOptions, type QueryClient } from '@tanstack/svelte-query';
import { type SettledEach, settleEach } from '#lib/api/client/settle-each.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import {
	FILESYSTEM_QUERY_SCOPE,
	filesystemQueryKeys,
} from '#lib/api/workloads/files-queries.ts';
import {
	DEFAULT_DIRECTORY_MODE,
	type FilesystemNode,
	getFilesystemParentPath,
	isSameOrDescendantPath,
	joinFilesystemPath,
} from '#lib/api/workloads/filesystem-path.ts';
import {
	type ToolboxClient,
	withRenewedAccess,
} from '#lib/api/workloads/toolbox.ts';

const FILE_CHANGED_MESSAGE =
	'This file changed after you opened it. Reload it, then apply your edit again.';
const FILE_EXISTS_MESSAGE = 'A file or folder with this name already exists.';

const PATH_QUERY_KINDS: ReadonlySet<string> = new Set([
	'details',
	'directory',
	'preview',
]);

interface CreateNodeVariables {
	name: string;
	parentPath: string;
}

interface DeleteNodeVariables {
	isDir: boolean;
	path: string;
}

interface MoveNodeVariables {
	destination: string;
	source: string;
}

const FILE_UPLOAD_CONCURRENCY = 4;

export interface FileUploadProgress {
	completed: number;
	total: number;
}

export interface FileUploadResult extends SettledEach<File> {
	parentPath: string;
}

interface UploadFilesVariables {
	files: readonly File[];
	parentPath: string;
	onProgress?: (progress: FileUploadProgress) => void;
}

function invalidateDirectory(
	queryClient: QueryClient,
	client: ToolboxClient,
	path: string
): Promise<void> {
	return queryClient.invalidateQueries({
		queryKey: filesystemQueryKeys.directory(client.scope, path),
	});
}

async function invalidatePath(
	queryClient: QueryClient,
	client: ToolboxClient,
	path: string
): Promise<void> {
	await Promise.all([
		invalidateDirectory(queryClient, client, getFilesystemParentPath(path)),
		queryClient.invalidateQueries({
			queryKey: filesystemQueryKeys.details(client.scope, path),
		}),
		queryClient.invalidateQueries({
			queryKey: filesystemQueryKeys.previews(client.scope, path),
		}),
	]);
}

function removePathQueries(
	queryClient: QueryClient,
	client: ToolboxClient,
	path: string
): void {
	queryClient.removeQueries({
		predicate: (query) => {
			const [scope, workloadId, kind, queryPath] = query.queryKey;
			return (
				scope === FILESYSTEM_QUERY_SCOPE &&
				workloadId === client.scope &&
				typeof kind === 'string' &&
				PATH_QUERY_KINDS.has(kind) &&
				typeof queryPath === 'string' &&
				isSameOrDescendantPath(queryPath, path)
			);
		},
	});
}

function filesystemMutationMeta(client: ToolboxClient, failure: string) {
	return {
		failure,
		invalidates: [filesystemQueryKeys.searches(client.scope)],
	};
}

export function createFolderMutationOptions(
	client: ToolboxClient,
	queryClient: QueryClient
) {
	return mutationOptions({
		mutationFn: async ({ name, parentPath }: CreateNodeVariables) => {
			const path = joinFilesystemPath(parentPath, name);
			await withRenewedAccess(client, () =>
				createFolder({
					client: client.client,
					query: { path, mode: DEFAULT_DIRECTORY_MODE },
				})
			);
			return { parentPath, path };
		},
		onSuccess: ({ parentPath }) =>
			invalidateDirectory(queryClient, client, parentPath),
		meta: filesystemMutationMeta(client, 'Failed to create folder'),
	});
}

async function fileExists(
	client: ToolboxClient,
	parentPath: string,
	name: string
): Promise<boolean> {
	const siblings = await withRenewedAccess(client, () =>
		listFiles({ client: client.client, query: { path: parentPath } })
	);
	return siblings.data.some((entry) => entry.name === name);
}

export function createFileMutationOptions(
	client: ToolboxClient,
	queryClient: QueryClient
) {
	return mutationOptions({
		mutationFn: async ({ name, parentPath }: CreateNodeVariables) => {
			if (await fileExists(client, parentPath, name)) {
				throw new SnapflowError(FILE_EXISTS_MESSAGE);
			}
			const path = joinFilesystemPath(parentPath, name);
			await withRenewedAccess(client, () =>
				uploadFile({
					client: client.client,
					query: { path },
					body: { file: new Blob([]) },
				})
			);
			return { parentPath, path };
		},
		onSuccess: ({ parentPath }) =>
			invalidateDirectory(queryClient, client, parentPath),
		meta: filesystemMutationMeta(client, 'Failed to create file'),
	});
}

interface SaveFileVariables {
	node: FilesystemNode;
	content: string;
}

export function saveFileMutationOptions(
	client: ToolboxClient,
	queryClient: QueryClient
) {
	return mutationOptions({
		mutationFn: async ({ node, content }: SaveFileVariables) => {
			const current = await withRenewedAccess(client, () =>
				getFileInfo({ client: client.client, query: { path: node.path } })
			);
			if (current.data.modifiedAt !== node.modifiedAt) {
				throw new SnapflowError(FILE_CHANGED_MESSAGE);
			}
			await withRenewedAccess(client, () =>
				uploadFile({
					client: client.client,
					query: { path: node.path },
					body: { file: new Blob([content]) },
				})
			);
			return node.path;
		},
		onSuccess: (path) => invalidatePath(queryClient, client, path),
		meta: { failure: 'Failed to save file', success: 'File saved' },
	});
}

export type FilePermissions = Omit<SetFilePermissionsData['query'], 'path'>;

interface SetPermissionsVariables {
	path: string;
	permissions: FilePermissions;
}

export function setPermissionsMutationOptions(
	client: ToolboxClient,
	queryClient: QueryClient
) {
	return mutationOptions({
		mutationFn: async ({ path, permissions }: SetPermissionsVariables) => {
			await withRenewedAccess(client, () =>
				setFilePermissions({
					client: client.client,
					query: { path, ...permissions },
				})
			);
			return path;
		},
		onSuccess: (path) => invalidatePath(queryClient, client, path),
		meta: {
			failure: 'Failed to change permissions',
			success: 'Permissions changed',
		},
	});
}

export function deleteNodeMutationOptions(
	client: ToolboxClient,
	queryClient: QueryClient
) {
	return mutationOptions({
		mutationFn: async ({ isDir, path }: DeleteNodeVariables) => {
			await withRenewedAccess(client, () =>
				deleteFile({
					client: client.client,
					query: { path, recursive: isDir },
				})
			);
			return path;
		},
		onSuccess: (path) => {
			removePathQueries(queryClient, client, path);
			return invalidateDirectory(
				queryClient,
				client,
				getFilesystemParentPath(path)
			);
		},
		meta: filesystemMutationMeta(client, 'Failed to delete item'),
	});
}

function moveMutationOptions(
	client: ToolboxClient,
	queryClient: QueryClient,
	failure: string
) {
	return mutationOptions({
		mutationFn: async ({ destination, source }: MoveNodeVariables) => {
			await withRenewedAccess(client, () =>
				moveFile({
					client: client.client,
					query: { source, destination },
				})
			);
			return { destination, source };
		},
		onSuccess: async ({ destination, source }) => {
			removePathQueries(queryClient, client, source);
			await Promise.all([
				invalidateDirectory(
					queryClient,
					client,
					getFilesystemParentPath(source)
				),
				invalidateDirectory(
					queryClient,
					client,
					getFilesystemParentPath(destination)
				),
			]);
		},
		meta: filesystemMutationMeta(client, failure),
	});
}

export function moveNodeMutationOptions(
	client: ToolboxClient,
	queryClient: QueryClient
) {
	return moveMutationOptions(client, queryClient, 'Failed to move item');
}

export function renameNodeMutationOptions(
	client: ToolboxClient,
	queryClient: QueryClient
) {
	return moveMutationOptions(client, queryClient, 'Failed to rename item');
}

export function uploadFilesMutationOptions(
	client: ToolboxClient,
	queryClient: QueryClient
) {
	return mutationOptions({
		mutationFn: async ({
			files,
			parentPath,
			onProgress,
		}: UploadFilesVariables): Promise<FileUploadResult> => {
			const { failed, succeeded } = await settleEach(
				files,
				(file) =>
					withRenewedAccess(client, () =>
						uploadFile({
							client: client.client,
							query: { path: joinFilesystemPath(parentPath, file.name) },
							body: { file },
						})
					),
				{
					concurrency: FILE_UPLOAD_CONCURRENCY,
					onSettled: (completed) =>
						onProgress?.({ completed, total: files.length }),
				}
			);
			const [firstFailure] = failed;
			if (succeeded.length === 0 && firstFailure) throw firstFailure.error;
			return { failed, parentPath, succeeded };
		},
		onSuccess: ({ parentPath }) =>
			invalidateDirectory(queryClient, client, parentPath),
		meta: filesystemMutationMeta(client, 'Failed to upload files'),
	});
}
