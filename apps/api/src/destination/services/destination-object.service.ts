/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { basename } from 'node:path/posix';
import { paginateListObjectsV2 } from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { ObjectInspectionService } from '../../object-storage/services/object-inspection.service';
import type { ObjectInspection } from '../../object-storage/types/object-inspection.types';
import type { ObjectStore } from '../../object-storage/types/object-store.types';
import {
	presignDownload,
	removeObject,
} from '../../object-storage/utils/object-store.util';
import {
	DESTINATION_DOWNLOAD_URL_SECONDS,
	DESTINATION_LIST_MAXIMUM_PAGES,
	FILE_KEY_ENCODING,
} from '../constants/destination.constants';
import type { Destination } from '../entities/destination.entity';
import { DESTINATION_ERRORS } from '../exceptions/destination.exception';
import type {
	DestinationFile,
	DestinationFilePage,
	DestinationFileQuery,
	DestinationRetention,
} from '../types/destination.types';
import { unwrapFileKey } from '../utils/age-key.util';
import { destinationFailure } from '../utils/destination-failure.util';
import { isEncryptedObject } from '../utils/destination-object-key.util';
import { expiredFiles, newestFirst } from '../utils/destination-retention.util';
import { DestinationCipher } from './destination-cipher.service';
import { DestinationStoreService } from './destination-store.service';

@Injectable()
export class DestinationObjectService {
	constructor(
		private readonly stores: DestinationStoreService,
		private readonly cipher: DestinationCipher,
		private readonly inspections: ObjectInspectionService
	) {}

	async run<Result>(
		destination: Destination,
		operation: (store: ObjectStore) => Promise<Result>
	): Promise<Result> {
		try {
			return await this.stores.use(destination, operation);
		} catch (error) {
			throw DESTINATION_ERRORS.connectionFailed(
				destination.bucket,
				destinationFailure(error),
				error
			);
		}
	}

	async list(
		destination: Destination,
		{ prefix, search, matches, limit }: DestinationFileQuery
	): Promise<DestinationFilePage> {
		const term = search?.toLowerCase();
		const scan = await this.run(destination, (store) =>
			scanFiles(
				store,
				prefix,
				(file) =>
					(!term || file.key.toLowerCase().includes(term)) &&
					(!matches || matches(file))
			)
		);
		return {
			files: newestFirst(scan.files).slice(0, limit),
			truncated: scan.truncated || scan.files.length > limit,
		};
	}

	inspect(
		destination: Destination,
		objectKey: string
	): Promise<ObjectInspection | null> {
		return this.run(destination, (store) =>
			this.inspections.inspect(store, objectKey)
		);
	}

	downloadUrl(destination: Destination, objectKey: string): Promise<string> {
		return this.run(destination, (store) =>
			presignDownload(
				store,
				objectKey,
				DESTINATION_DOWNLOAD_URL_SECONDS,
				basename(objectKey)
			)
		);
	}

	removeMatching(
		destination: Destination,
		prefix: string,
		owns: (file: DestinationFile) => boolean
	): Promise<void> {
		return this.run(destination, async (store) => {
			let page: DestinationFilePage;
			do {
				page = await scanFiles(store, prefix, owns);
				await removeObjects(
					store,
					page.files.map(({ key }) => key)
				);
			} while (page.truncated && page.files.length > 0);
		});
	}

	prune(
		destination: Destination,
		prefix: string,
		retention: DestinationRetention,
		owns: (file: DestinationFile) => boolean
	): Promise<string[]> {
		return this.run(destination, async (store) => {
			const { files } = await scanFiles(store, prefix, owns);
			const expired = expiredFiles(files, retention, new Date()).map(
				({ key }) => key
			);
			await removeObjects(store, expired);
			return expired;
		});
	}

	async sealFileKey(
		destination: Destination,
		objectStart: Uint8Array
	): Promise<string> {
		const identity = this.cipher.encryptionKey(destination);
		if (!identity) throw DESTINATION_ERRORS.encryptionKeyMissing();
		const fileKey = await unwrapFileKey(identity, objectStart).catch(
			(error: unknown) => {
				throw DESTINATION_ERRORS.fileUnreadable(error);
			}
		);
		return this.cipher.sealFileKey(
			destination,
			Buffer.from(fileKey).toString(FILE_KEY_ENCODING)
		);
	}

	openFileKey(destination: Destination, sealedFileKey: string): string {
		return this.cipher.openFileKey(destination, sealedFileKey);
	}
}

async function scanFiles(
	{ bucket, client }: ObjectStore,
	prefix: string | undefined,
	matches: (file: DestinationFile) => boolean
): Promise<DestinationFilePage> {
	const files: DestinationFile[] = [];
	let pages = 0;
	for await (const page of paginateListObjectsV2(
		{ client },
		{ Bucket: bucket, Prefix: prefix }
	)) {
		for (const { Key, Size, LastModified } of page.Contents ?? []) {
			if (!Key || !LastModified) continue;
			const file = {
				key: Key,
				sizeBytes: Size ?? 0,
				modifiedAt: LastModified,
				encrypted: isEncryptedObject(Key),
			};
			if (matches(file)) files.push(file);
		}
		pages += 1;
		if (pages >= DESTINATION_LIST_MAXIMUM_PAGES) {
			return { files, truncated: page.IsTruncated === true };
		}
	}
	return { files, truncated: false };
}

async function removeObjects(
	store: ObjectStore,
	objectKeys: readonly string[]
): Promise<void> {
	for (const objectKey of objectKeys) await removeObject(store, objectKey);
}
