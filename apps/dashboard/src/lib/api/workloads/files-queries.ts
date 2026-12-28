/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BYTES_PER_MIB } from '@snapflow/schemas/common/constants/byte.constants';
import {
	type DownloadFileData,
	type DownloadFolderData,
	downloadFile,
	getFileInfo,
	listFiles,
	searchFiles,
} from '@snapflow/toolbox-api-client';
import {
	keepPreviousData,
	queryOptions,
	skipToken,
} from '@tanstack/svelte-query';
import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import {
	type FilesystemNode,
	getFilesystemParentPath,
	ROOT_NODE,
	ROOT_PATH,
	sortFilesystemEntries,
	toFilesystemNode,
} from '#lib/api/workloads/filesystem-path.ts';
import {
	shouldRetryToolboxRequest,
	type ToolboxClient,
} from '#lib/api/workloads/toolbox.ts';
import { downloadUrl } from '#lib/utils/download-file.ts';

const DOWNLOAD_FILE_URL: DownloadFileData['url'] = '/files/download';
const DOWNLOAD_FOLDER_URL: DownloadFolderData['url'] = '/files/archive';
export const FILE_SEARCH_MINIMUM_CHARACTERS = 3;
export const FILE_PREVIEW_MAXIMUM_BYTES = 10 * BYTES_PER_MIB;
export const FILE_PREVIEW_VIRTUALIZATION_BYTES = 524_288;
export const FILE_PREVIEW_WRAP_MAXIMUM_BYTES = 262_144;
export const FILE_RICH_PREVIEW_MAXIMUM_BYTES = 524_288;
const FILE_EDIT_MAXIMUM_BYTES = BYTES_PER_MIB;
const FOLDER_TOO_LARGE_MESSAGE =
	'This folder is larger than 10 GiB, the limit for a download. Download its subfolders one by one.';

export type FilePreview =
	| { kind: 'binary' }
	| { kind: 'image'; blob: Blob }
	| { kind: 'text'; content: string; editable: boolean };

const BINARY_SAMPLE_BYTES = 1024;
const IMAGE_MIME_TYPES: ReadonlyMap<string, string> = new Map(
	Object.entries({
		apng: 'image/apng',
		avif: 'image/avif',
		bmp: 'image/bmp',
		gif: 'image/gif',
		jpeg: 'image/jpeg',
		jpg: 'image/jpeg',
		png: 'image/png',
		svg: 'image/svg+xml',
		webp: 'image/webp',
	})
);

function isProbablyBinary(bytes: Uint8Array): boolean {
	const sampleLength = Math.min(bytes.length, BINARY_SAMPLE_BYTES);
	for (let index = 0; index < sampleLength; index += 1) {
		if (bytes[index] === 0) return true;
	}
	return false;
}

function getImageMimeType(path: string): string | null {
	const extension = path.split('.').at(-1)?.toLowerCase();
	return extension ? (IMAGE_MIME_TYPES.get(extension) ?? null) : null;
}

const FILESYSTEM_CACHE_MILLISECONDS = 60_000;
export const FILESYSTEM_QUERY_SCOPE = 'workload-filesystem';

export const filesystemQueryKeys = {
	all: (scope: string) => [FILESYSTEM_QUERY_SCOPE, scope] as const,
	details: (scope: string, path: string) =>
		[...filesystemQueryKeys.all(scope), 'details', path] as const,
	directory: (scope: string, path: string) =>
		[...filesystemQueryKeys.all(scope), 'directory', path] as const,
	previews: (scope: string, path: string) =>
		[...filesystemQueryKeys.all(scope), 'preview', path] as const,
	preview: (scope: string, path: string, modifiedAt?: string) =>
		[...filesystemQueryKeys.previews(scope, path), modifiedAt] as const,
	searches: (scope: string) =>
		[...filesystemQueryKeys.all(scope), 'search'] as const,
	search: (scope: string, search: string) =>
		[...filesystemQueryKeys.searches(scope), search] as const,
};

export function directoryQueryOptions(client: ToolboxClient, path: string) {
	return queryOptions({
		queryKey: filesystemQueryKeys.directory(client.scope, path),
		queryFn: async ({ signal }) => {
			const response = await listFiles({
				client: client.client,
				query: { path },
				signal,
			});
			return sortFilesystemEntries(response.data).map((entry) =>
				toFilesystemNode(path, entry)
			);
		},
		retry: shouldRetryToolboxRequest,
		staleTime: FILESYSTEM_CACHE_MILLISECONDS,
	});
}

async function fetchFilesystemNode(
	client: ToolboxClient,
	path: string,
	signal: AbortSignal
): Promise<FilesystemNode> {
	if (path === ROOT_PATH) return ROOT_NODE;
	const response = await getFileInfo({
		client: client.client,
		query: { path },
		signal,
	});
	return {
		...toFilesystemNode(getFilesystemParentPath(path), response.data),
		id: path,
		path,
	};
}

export function fileDetailsQueryOptions(
	client: ToolboxClient,
	path: string | null
) {
	return queryOptions({
		queryKey: filesystemQueryKeys.details(client.scope, path ?? ROOT_PATH),
		queryFn:
			path === null
				? skipToken
				: ({ signal }) => fetchFilesystemNode(client, path, signal),
		retry: shouldRetryToolboxRequest,
		staleTime: FILESYSTEM_CACHE_MILLISECONDS,
	});
}

const RANGE_HEADER = 'Range';
const BYTE_RANGE_UNIT = 'bytes';

interface FileDownloadOptions {
	signal?: AbortSignal;
	maximumBytes?: number;
}

async function fetchFileBlob(
	client: ToolboxClient,
	path: string,
	{ signal, maximumBytes }: FileDownloadOptions = {}
): Promise<Blob> {
	const response = await downloadFile({
		client: client.client,
		query: { path },
		headers:
			maximumBytes === undefined
				? undefined
				: { [RANGE_HEADER]: `${BYTE_RANGE_UNIT}=0-${maximumBytes - 1}` },
		parseAs: 'blob',
		signal,
	});
	if (!(response.data instanceof Blob)) {
		throw new SnapflowError('The file could not be downloaded.');
	}
	return response.data;
}

async function assertFolderDownloadable(
	{ client }: ToolboxClient,
	path: string
): Promise<void> {
	try {
		await client.head({ url: DOWNLOAD_FOLDER_URL, query: { path } });
	} catch (error) {
		if (
			error instanceof SnapflowError &&
			error.status === HttpStatus.PAYLOAD_TOO_LARGE
		) {
			throw new SnapflowError(FOLDER_TOO_LARGE_MESSAGE);
		}
		throw error;
	}
}

export async function downloadNode(
	client: ToolboxClient,
	{ isDir, path }: FilesystemNode
): Promise<void> {
	await client.ensureAccess();
	if (isDir) await assertFolderDownloadable(client, path);
	else await getFileInfo({ client: client.client, query: { path } });
	downloadUrl(
		client.client.buildUrl({
			url: isDir ? DOWNLOAD_FOLDER_URL : DOWNLOAD_FILE_URL,
			query: { path },
		})
	);
}

async function fetchFilePreview(
	client: ToolboxClient,
	path: string,
	signal: AbortSignal
): Promise<FilePreview> {
	const blob = await fetchFileBlob(client, path, {
		signal,
		maximumBytes: FILE_PREVIEW_MAXIMUM_BYTES,
	});
	const bytes = new Uint8Array(await blob.arrayBuffer());
	const imageMimeType = getImageMimeType(path);
	if (imageMimeType) {
		return { kind: 'image', blob: new Blob([bytes], { type: imageMimeType }) };
	}
	if (isProbablyBinary(bytes)) return { kind: 'binary' };
	const content = new TextDecoder(undefined, { ignoreBOM: true }).decode(bytes);
	return {
		kind: 'text',
		content,
		editable:
			bytes.length <= FILE_EDIT_MAXIMUM_BYTES && encodesTo(content, bytes),
	};
}

function encodesTo(content: string, bytes: Uint8Array): boolean {
	const encoded = new TextEncoder().encode(content);
	return (
		encoded.length === bytes.length &&
		encoded.every((byte, index) => byte === bytes[index])
	);
}

function isPreviewable(node: FilesystemNode | null): node is FilesystemNode {
	return (
		node !== null && !node.isDir && node.size <= FILE_PREVIEW_MAXIMUM_BYTES
	);
}

export function filePreviewQueryOptions(
	client: ToolboxClient,
	node: FilesystemNode | null
) {
	return queryOptions({
		queryKey: filesystemQueryKeys.preview(
			client.scope,
			node?.path ?? ROOT_PATH,
			node?.modifiedAt
		),
		queryFn: isPreviewable(node)
			? ({ signal }) => fetchFilePreview(client, node.path, signal)
			: skipToken,
		retry: shouldRetryToolboxRequest,
		staleTime: FILESYSTEM_CACHE_MILLISECONDS,
	});
}

const GLOB_WILDCARD = '*';
const GLOB_METACHARACTERS = /[*?[\\]/g;
const GLOB_ESCAPED_MATCH = '\\$&';

export function fileSearchQueryOptions(client: ToolboxClient, search: string) {
	const normalizedSearch = search.trim();
	return queryOptions({
		queryKey: filesystemQueryKeys.search(client.scope, normalizedSearch),
		queryFn:
			normalizedSearch.length < FILE_SEARCH_MINIMUM_CHARACTERS
				? skipToken
				: async ({ signal }) => {
						const response = await searchFiles({
							client: client.client,
							query: {
								path: ROOT_PATH,
								pattern: `${GLOB_WILDCARD}${normalizedSearch.replace(GLOB_METACHARACTERS, GLOB_ESCAPED_MATCH)}${GLOB_WILDCARD}`,
							},
							signal,
						});
						return response.data.files;
					},
		placeholderData: keepPreviousData,
		retry: shouldRetryToolboxRequest,
		staleTime: FILESYSTEM_CACHE_MILLISECONDS,
	});
}
