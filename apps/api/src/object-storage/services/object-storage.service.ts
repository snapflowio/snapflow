/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createReadStream } from 'node:fs';
import {
	DeleteObjectsCommand,
	PutObjectCommand,
	paginateListObjectsV2,
	S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
	BadRequestException,
	Injectable,
	type OnApplicationShutdown,
	ServiceUnavailableException,
} from '@nestjs/common';
import { chunks } from '../../common/utils/array-chunks.util';
import { apiError } from '../../common/utils/error/api-error.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	BUILD_CONTEXT_HASH_PATTERN,
	buildContextObjectKey,
	MAXIMUM_BUILD_CONTEXTS,
} from '../constants/build-context.constants';
import { PRESIGNED_URL_LIFETIME_SECONDS } from '../constants/object-storage.constants';
import { OBJECT_STORAGE_UNAVAILABLE_MESSAGE } from '../constants/object-storage-error.constants';
import { ObjectStorageErrorCode } from '../enums/object-storage-error-code.enum';
import type { ObjectStorageLocation } from '../types/object-storage-location.types';
import type { ObjectStore } from '../types/object-store.types';
import { headObject, presignDownload } from '../utils/object-store.util';
import { staticCredentials } from '../utils/s3-credentials.util';

const maximumDeleteBatch = 1000;

export interface StoredObject {
	key: string;
	sizeBytes: number;
	lastModified: Date;
}

interface StoredFile {
	path: string;
	sizeBytes: number;
}

@Injectable()
export class ObjectStorageService implements OnApplicationShutdown {
	private client: S3Client | undefined;

	constructor(private readonly configService: TypedConfigService) {}

	onApplicationShutdown(): void {
		this.client?.destroy();
	}

	async deleteObjects(objectKeys: readonly string[]): Promise<void> {
		const { bucket, client } = this.storage();
		for (const batch of chunks(objectKeys, maximumDeleteBatch)) {
			const result = await client.send(
				new DeleteObjectsCommand({
					Bucket: bucket,
					Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
				})
			);
			const failure = result.Errors?.[0];
			if (failure) {
				throw new Error(
					`Failed to delete object ${failure.Key}: ${failure.Code} ${failure.Message}`
				);
			}
		}
	}

	async *listObjectPages(prefix?: string): AsyncGenerator<StoredObject[]> {
		for await (const page of this.objectPages(prefix)) {
			yield (page.Contents ?? []).flatMap(({ Key, Size, LastModified }) =>
				Key && LastModified
					? [{ key: Key, sizeBytes: Size ?? 0, lastModified: LastModified }]
					: []
			);
		}
	}

	async deletePrefix(prefix: string): Promise<void> {
		for await (const page of this.objectPages(prefix)) {
			await this.deleteObjects(
				(page.Contents ?? []).flatMap(({ Key }) => (Key ? [Key] : []))
			);
		}
	}

	private objectPages(prefix?: string) {
		const { bucket, client } = this.storage();
		return paginateListObjectsV2(
			{ client },
			{ Bucket: bucket, Prefix: prefix }
		);
	}

	async createUpload(
		objectKey: string,
		contentType: string,
		expiresInSeconds: number,
		contentLength?: number
	): Promise<string> {
		const { bucket, client } = this.storage();
		return getSignedUrl(
			client,
			new PutObjectCommand({
				Bucket: bucket,
				Key: objectKey,
				ContentType: contentType,
				ContentLength: contentLength,
			}),
			{ expiresIn: expiresInSeconds }
		);
	}

	async putObject(
		objectKey: string,
		body: Uint8Array,
		contentType: string
	): Promise<void> {
		const { bucket, client } = this.storage();
		await client.send(
			new PutObjectCommand({
				Bucket: bucket,
				Key: objectKey,
				Body: body,
				ContentType: contentType,
			})
		);
	}

	async putFile(
		objectKey: string,
		{ path, sizeBytes }: StoredFile,
		contentType: string,
		signal: AbortSignal
	): Promise<void> {
		const { bucket, client } = this.storage();
		await client.send(
			new PutObjectCommand({
				Bucket: bucket,
				Key: objectKey,
				Body: createReadStream(path),
				ContentLength: sizeBytes,
				ContentType: contentType,
			}),
			{ abortSignal: signal }
		);
	}

	async existingObjects(
		objectKeys: readonly string[],
		modifiedSince?: Date
	): Promise<Set<string>> {
		const store = this.storage();
		const found = await Promise.all(
			objectKeys.map(async (key) => {
				const head = await headObject(store, key);
				if (!head) return undefined;
				const { LastModified } = head;
				return modifiedSince && LastModified && LastModified < modifiedSince
					? undefined
					: key;
			})
		);
		return new Set(found.filter((key) => key !== undefined));
	}

	location(): ObjectStorageLocation {
		const endpoint = this.configService.get('s3.endpoint');
		if (!endpoint) {
			throw new ServiceUnavailableException(
				apiError(
					ObjectStorageErrorCode.UNAVAILABLE,
					OBJECT_STORAGE_UNAVAILABLE_MESSAGE
				)
			);
		}
		return {
			endpoint,
			region: this.configService.getOrThrow('s3.region'),
			bucket: this.configService.getOrThrow('s3.defaultBucket'),
		};
	}

	storage(): ObjectStore {
		const { endpoint, region, bucket } = this.location();
		const credentials = staticCredentials(
			this.configService.get('s3.accessKey'),
			this.configService.get('s3.secretKey')
		);
		this.client ??= new S3Client({
			endpoint,
			region,
			forcePathStyle: true,
			requestChecksumCalculation: 'WHEN_REQUIRED',
			...(credentials ? { credentials } : {}),
		});
		return { bucket, client: this.client };
	}

	async getBuildContextDownloads(
		organizationId: string,
		contextHashes: string[]
	) {
		if (contextHashes.length === 0) {
			return [];
		}
		const hashes = normalizeBuildContextHashes(contextHashes);
		const store = this.storage();
		return Promise.all(
			hashes.map(async (hash) => ({
				hash,
				downloadUrl: await presignDownload(
					store,
					buildContextObjectKey(organizationId, hash),
					PRESIGNED_URL_LIFETIME_SECONDS.JOB_DOWNLOAD
				),
			}))
		);
	}
}

export function normalizeBuildContextHashes(
	contextHashes: readonly string[]
): string[] {
	if (contextHashes.length > MAXIMUM_BUILD_CONTEXTS) {
		throw new BadRequestException(
			apiError(
				ObjectStorageErrorCode.BUILD_CONTEXT_LIMIT_EXCEEDED,
				`A build can contain at most ${MAXIMUM_BUILD_CONTEXTS} context archives. Combine the build contexts and try again.`
			)
		);
	}
	return contextHashes.map((value) => {
		const hash = value.trim().toLowerCase();
		if (!BUILD_CONTEXT_HASH_PATTERN.test(hash)) {
			throw new BadRequestException(
				apiError(
					ObjectStorageErrorCode.BUILD_CONTEXT_HASH_INVALID,
					`Build context hash ${value} is not a valid SHA-256 hex digest. Upload the context again and use the returned hash.`
				)
			);
		}
		return hash;
	});
}
