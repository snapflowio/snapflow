/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	AbortMultipartUploadCommand,
	CompleteMultipartUploadCommand,
	CreateMultipartUploadCommand,
	NoSuchUpload,
	UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import {
	OBJECT_MULTIPART,
	PRESIGNED_URL_LIFETIME_SECONDS,
} from '../constants/object-storage.constants';
import type {
	MultipartPart,
	MultipartTarget,
	MultipartUpload,
} from '../types/object-multipart.types';
import type { ObjectStore } from '../types/object-store.types';
import { headObject } from '../utils/object-store.util';

@Injectable()
export class ObjectMultipartService {
	async create(
		{ bucket, client }: ObjectStore,
		{ objectKey, contentType, maximumSizeBytes, metadata }: MultipartTarget
	): Promise<MultipartUpload> {
		const partSizeBytes = partSize(maximumSizeBytes);
		const { UploadId } = await client.send(
			new CreateMultipartUploadCommand({
				Bucket: bucket,
				Key: objectKey,
				ContentType: contentType,
				Metadata: metadata,
			})
		);
		if (!UploadId) {
			throw new Error(`Object storage started no upload for ${objectKey}`);
		}
		return { objectKey, uploadId: UploadId, partSizeBytes, maximumSizeBytes };
	}

	partUrl(
		{ bucket, client }: ObjectStore,
		upload: MultipartUpload,
		partNumber: number
	): Promise<string> {
		return getSignedUrl(
			client,
			new UploadPartCommand({
				Bucket: bucket,
				Key: upload.objectKey,
				UploadId: upload.uploadId,
				PartNumber: partNumber,
			}),
			{ expiresIn: PRESIGNED_URL_LIFETIME_SECONDS.MULTIPART_PART }
		);
	}

	async complete(
		store: ObjectStore,
		upload: MultipartUpload,
		parts: readonly MultipartPart[]
	): Promise<void> {
		const { bucket, client } = store;
		try {
			await client.send(
				new CompleteMultipartUploadCommand({
					Bucket: bucket,
					Key: upload.objectKey,
					UploadId: upload.uploadId,
					MultipartUpload: {
						Parts: parts.map(({ partNumber, etag }) => ({
							PartNumber: partNumber,
							ETag: etag,
						})),
					},
				})
			);
		} catch (error) {
			const completedEarlier =
				error instanceof NoSuchUpload &&
				(await headObject(store, upload.objectKey)) !== null;
			if (!completedEarlier) throw error;
		}
	}

	async abort(
		{ bucket, client }: ObjectStore,
		{ objectKey, uploadId }: MultipartUpload
	): Promise<void> {
		try {
			await client.send(
				new AbortMultipartUploadCommand({
					Bucket: bucket,
					Key: objectKey,
					UploadId: uploadId,
				})
			);
		} catch (error) {
			if (!(error instanceof NoSuchUpload)) throw error;
		}
	}
}

function partSize(maximumSizeBytes: number): number {
	const { MAXIMUM_PARTS, MINIMUM_PART_BYTES, MAXIMUM_PART_BYTES } =
		OBJECT_MULTIPART;
	const size = Math.max(
		MINIMUM_PART_BYTES,
		Math.ceil(maximumSizeBytes / MAXIMUM_PARTS)
	);
	if (size > MAXIMUM_PART_BYTES) {
		throw new Error(
			`An object of ${maximumSizeBytes} bytes exceeds the supported upload size`
		);
	}
	return size;
}
