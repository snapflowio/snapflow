/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import { S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import {
	type BuildContextUpload,
	type BuildContextUploads,
	createBuildContextUploads,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';
import * as pathe from 'pathe';
import * as tar from 'tar';
import {
	SnapflowError,
	SnapflowNotFoundError,
	SnapflowValidationError,
} from '../errors/snapflow-error';
import {
	type DockerignoreMatcher,
	dockerignoreMatcher,
} from '../image/dockerignore';
import type { Context } from '../image/image.types';
import { raceAbort } from '../utils/async';

const BUILD_CONTEXT_ARCHIVE_NAME = 'context.tar';
const BUILD_CONTEXT_TEMPORARY_PREFIX = 'snapflow-context-';
const HASH_READ_BUFFER_BYTES = 8192;
const PARENT_DIRECTORY = '..';
const PARENT_DIRECTORY_PREFIX = `${PARENT_DIRECTORY}/`;

interface BuildContextArchive {
	path: string;
	sha256: string;
	remove: () => Promise<void>;
}

export async function uploadBuildContexts(
	client: Client,
	contexts: readonly Context[],
	signal?: AbortSignal
): Promise<string[]> {
	const archives: BuildContextArchive[] = [];
	const matchers = new Map<string, DockerignoreMatcher>();
	try {
		for (const { sourcePath, archivePath, contextRoot } of contexts) {
			signal?.throwIfAborted();
			let isIgnored: DockerignoreMatcher | undefined;
			if (contextRoot) {
				isIgnored =
					matchers.get(contextRoot) ?? dockerignoreMatcher(contextRoot);
				matchers.set(contextRoot, isIgnored);
			}
			archives.push(await createTarArchive(sourcePath, archivePath, isIgnored));
		}
		const hashes = [...new Set(archives.map(({ sha256 }) => sha256))];
		const { data } = await createBuildContextUploads({
			client,
			body: { hashes },
			signal,
		});
		await uploadMissingArchives(data, archives, signal);
		return archives.map(({ sha256 }) => sha256);
	} finally {
		await Promise.all(archives.map((archive) => archive.remove()));
	}
}

async function uploadMissingArchives(
	target: BuildContextUploads,
	archives: readonly BuildContextArchive[],
	signal: AbortSignal | undefined
): Promise<void> {
	const missing = target.uploads.filter((upload) => !upload.exists);
	if (missing.length === 0) return;
	const clients = new Map<string, S3Client>();
	const archivePaths = new Map(
		archives.map(({ sha256, path }) => [sha256, path])
	);
	for (const upload of missing) {
		const archivePath = archivePaths.get(upload.hash);
		if (!archivePath) {
			throw new SnapflowError(
				`No local build context archive matches hash ${upload.hash}`
			);
		}
		signal?.throwIfAborted();
		const storage = uploadClient(clients, target, upload);
		const abortController = new AbortController();
		await raceAbort(
			new Upload({
				client: storage,
				abortController,
				params: {
					Bucket: target.bucket,
					Key: upload.key,
					Body: fs.createReadStream(archivePath),
				},
			}).done(),
			signal,
			() => abortController.abort(signal?.reason)
		);
	}
}

function uploadClient(
	clients: Map<string, S3Client>,
	{ endpoint, region }: BuildContextUploads,
	{ hash, credential }: BuildContextUpload
): S3Client {
	if (!credential) {
		throw new SnapflowError(
			`The build context upload response has no credential for archive ${hash}`
		);
	}
	const { accessKeyId, secretAccessKey, sessionToken } = credential;
	const existing = clients.get(sessionToken);
	if (existing) return existing;
	const client = new S3Client({
		endpoint,
		region,
		forcePathStyle: true,
		requestChecksumCalculation: 'WHEN_REQUIRED',
		credentials: { accessKeyId, secretAccessKey, sessionToken },
	});
	clients.set(sessionToken, client);
	return client;
}

async function createTarArchive(
	sourcePath: string,
	archiveBasePath: string,
	isIgnored?: DockerignoreMatcher
): Promise<BuildContextArchive> {
	if (!fs.existsSync(sourcePath)) {
		throw new SnapflowNotFoundError(`Path does not exist: ${sourcePath}`);
	}
	const temporaryDirectory = await fs.promises.mkdtemp(
		pathe.join(os.tmpdir(), BUILD_CONTEXT_TEMPORARY_PREFIX)
	);
	const remove = () =>
		fs.promises.rm(temporaryDirectory, { recursive: true, force: true });
	const archivePath = pathe.join(
		temporaryDirectory,
		BUILD_CONTEXT_ARCHIVE_NAME
	);
	try {
		const normalizedSourcePath = pathe.normalize(pathe.resolve(sourcePath));
		const normalizedArchiveBasePath = pathe.normalize(archiveBasePath);
		const basePrefix =
			normalizedArchiveBasePath === '.'
				? normalizedSourcePath
				: normalizedSourcePath.slice(
						0,
						normalizedSourcePath.length - normalizedArchiveBasePath.length
					);
		const escapingSymlinks: string[] = [];
		await tar.create(
			{
				cwd: basePrefix,
				file: archivePath,
				portable: true,
				noMtime: true,
				gzip: false,
				filter: (entryPath, entry) => {
					if (isIgnored?.(pathe.resolve(basePrefix, entryPath))) return false;
					if (
						'isSymbolicLink' in entry &&
						entry.isSymbolicLink() &&
						symlinkEscapesContext(basePrefix, entryPath)
					) {
						escapingSymlinks.push(entryPath);
						return false;
					}
					return true;
				},
			},
			[normalizedArchiveBasePath]
		);
		if (escapingSymlinks.length > 0) {
			throw new SnapflowValidationError(
				`Build context symlinks must use a relative target inside the context: ${escapingSymlinks.join(', ')}`
			);
		}
		return { path: archivePath, sha256: await hashFile(archivePath), remove };
	} catch (error) {
		await remove();
		throw error;
	}
}

function symlinkEscapesContext(basePrefix: string, entryPath: string): boolean {
	const target = fs.readlinkSync(pathe.resolve(basePrefix, entryPath));
	if (pathe.isAbsolute(target)) return true;
	const resolved = pathe.normalize(
		pathe.join(pathe.dirname(entryPath), target)
	);
	return (
		resolved === PARENT_DIRECTORY ||
		resolved.startsWith(PARENT_DIRECTORY_PREFIX)
	);
}

async function hashFile(filePath: string): Promise<string> {
	const hasher = crypto.createHash('sha256');
	for await (const chunk of fs.createReadStream(filePath, {
		highWaterMark: HASH_READ_BUFFER_BYTES,
	})) {
		hasher.update(chunk);
	}
	return hasher.digest('hex');
}
