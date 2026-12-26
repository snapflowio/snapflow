/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GetObjectCommand } from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { OBJECT_INSPECTION_BYTES } from '../constants/object-storage.constants';
import type { ObjectInspection } from '../types/object-inspection.types';
import type { ObjectStore } from '../types/object-store.types';
import { headObject } from '../utils/object-store.util';

@Injectable()
export class ObjectInspectionService {
	async inspect(
		store: ObjectStore,
		objectKey: string
	): Promise<ObjectInspection | null> {
		const head = await headObject(store, objectKey);
		if (!head) return null;
		const sizeBytes = head.ContentLength ?? 0;
		const bytes = Math.min(sizeBytes, OBJECT_INSPECTION_BYTES);
		const [start, end] = await Promise.all([
			readRange(store, objectKey, 0, bytes),
			readRange(store, objectKey, sizeBytes - bytes, bytes),
		]);
		return { sizeBytes, metadata: head.Metadata ?? {}, start, end };
	}
}

async function readRange(
	{ bucket, client }: ObjectStore,
	objectKey: string,
	offset: number,
	bytes: number
): Promise<Uint8Array> {
	if (bytes === 0) return new Uint8Array();
	const { Body } = await client.send(
		new GetObjectCommand({
			Bucket: bucket,
			Key: objectKey,
			Range: `bytes=${offset}-${offset + bytes - 1}`,
		})
	);
	return Body ? Body.transformToByteArray() : new Uint8Array();
}
