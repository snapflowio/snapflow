/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DeleteObjectCommand,
	GetObjectCommand,
	HeadObjectCommand,
	type HeadObjectCommandOutput,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { ObjectStore } from '../types/object-store.types';
import { isObjectNotFound } from './object-storage-error.util';

export async function headObject(
	{ bucket, client }: ObjectStore,
	objectKey: string
): Promise<HeadObjectCommandOutput | null> {
	try {
		return await client.send(
			new HeadObjectCommand({ Bucket: bucket, Key: objectKey })
		);
	} catch (error) {
		if (isObjectNotFound(error)) return null;
		throw error;
	}
}

export async function objectSize(
	store: ObjectStore,
	objectKey: string
): Promise<number | null> {
	const head = await headObject(store, objectKey);
	return head && (head.ContentLength ?? 0);
}

export async function removeObject(
	{ bucket, client }: ObjectStore,
	objectKey: string
): Promise<void> {
	await client.send(
		new DeleteObjectCommand({ Bucket: bucket, Key: objectKey })
	);
}

export function presignDownload(
	{ bucket, client }: ObjectStore,
	objectKey: string,
	expiresInSeconds: number,
	fileName?: string
): Promise<string> {
	return getSignedUrl(
		client,
		new GetObjectCommand({
			Bucket: bucket,
			Key: objectKey,
			...(fileName !== undefined && {
				ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
			}),
		}),
		{ expiresIn: expiresInSeconds }
	);
}
