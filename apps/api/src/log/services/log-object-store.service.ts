/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import { isObjectNotFound } from '../../object-storage/utils/object-storage-error.util';
import { MACHINE_LOG_LIMITS } from '../constants/log.constants';

const READ_RANGE = `bytes=0-${MACHINE_LOG_LIMITS.MAXIMUM_CHUNK_BYTES}`;

@Injectable()
export class LogObjectStoreService {
	constructor(private readonly objectStorage: ObjectStorageService) {}

	async storedBytes(objectKey: string): Promise<number | null> {
		const { bucket, client } = this.objectStorage.storage();
		try {
			const { ContentLength } = await client.send(
				new HeadObjectCommand({ Bucket: bucket, Key: objectKey })
			);
			return ContentLength ?? null;
		} catch (error) {
			if (isObjectNotFound(error)) return null;
			throw error;
		}
	}

	async read(objectKey: string): Promise<Uint8Array | null> {
		const { bucket, client } = this.objectStorage.storage();
		try {
			const { Body } = await client.send(
				new GetObjectCommand({
					Bucket: bucket,
					Key: objectKey,
					Range: READ_RANGE,
				})
			);
			const body = await Body?.transformToByteArray();
			return body && body.byteLength <= MACHINE_LOG_LIMITS.MAXIMUM_CHUNK_BYTES
				? body
				: null;
		} catch (error) {
			if (isObjectNotFound(error)) return null;
			throw error;
		}
	}
}
