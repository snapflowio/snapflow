/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { DestinationObjectService } from '../../destination/services/destination-object.service';
import { DestinationStoreService } from '../../destination/services/destination-store.service';
import { encryptedObjectKey } from '../../destination/utils/destination-object-key.util';
import type { JobObjectDownload } from '../../machine/dto/contract/command-job-payload.dto';
import { PRESIGNED_URL_LIFETIME_SECONDS } from '../../object-storage/constants/object-storage.constants';
import { ObjectMultipartService } from '../../object-storage/services/object-multipart.service';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import type {
	MultipartPart,
	MultipartTarget,
} from '../../object-storage/types/object-multipart.types';
import type { ObjectStore } from '../../object-storage/types/object-store.types';
import {
	objectSize,
	presignDownload,
	removeObject,
} from '../../object-storage/utils/object-store.util';
import type {
	StoredJobObject,
	StoredJobUpload,
} from '../types/stored-job-payload.types';

export interface JobObjectTarget extends MultipartTarget {
	destinationId: string | null;
}

@Injectable()
export class JobObjectStoreService {
	constructor(
		private readonly multipart: ObjectMultipartService,
		private readonly objectStorage: ObjectStorageService,
		private readonly destinations: DestinationStoreService,
		private readonly destinationObjects: DestinationObjectService
	) {}

	async start({
		destinationId,
		...target
	}: JobObjectTarget): Promise<StoredJobUpload> {
		if (!destinationId) {
			const upload = await this.multipart.create(
				this.objectStorage.storage(),
				target
			);
			return { ...upload, destinationId };
		}
		const destination = await this.destinations.find(destinationId);
		const recipient = destination.encryptionEnabled
			? destination.encryptionRecipient
			: null;
		const upload = await this.destinationObjects.run(destination, (store) =>
			this.multipart.create(store, {
				...target,
				objectKey: recipient
					? encryptedObjectKey(target.objectKey)
					: target.objectKey,
			})
		);
		return { ...upload, destinationId, ...(recipient ? { recipient } : {}) };
	}

	partUrl(upload: StoredJobUpload, partNumber: number): Promise<string> {
		return this.store(upload.destinationId, (store) =>
			this.multipart.partUrl(store, upload, partNumber)
		);
	}

	complete(
		upload: StoredJobUpload,
		parts: readonly MultipartPart[]
	): Promise<number | null> {
		return this.store(upload.destinationId, async (store) => {
			await this.multipart.complete(store, upload, parts);
			return objectSize(store, upload.objectKey);
		});
	}

	abort(upload: StoredJobUpload): Promise<void> {
		return this.store(upload.destinationId, (store) =>
			this.multipart.abort(store, upload)
		);
	}

	remove(upload: StoredJobUpload): Promise<void> {
		return this.store(upload.destinationId, (store) =>
			removeObject(store, upload.objectKey)
		);
	}

	async download({
		objectKey,
		destinationId,
		sealedFileKey,
		...object
	}: StoredJobObject): Promise<JobObjectDownload> {
		const url = await this.store(destinationId, (store) =>
			presignDownload(
				store,
				objectKey,
				PRESIGNED_URL_LIFETIME_SECONDS.JOB_DOWNLOAD
			)
		);
		if (!destinationId || !sealedFileKey) {
			return { ...object, url };
		}
		return {
			...object,
			url,
			fileKey: this.destinationObjects.openFileKey(
				await this.destinations.find(destinationId),
				sealedFileKey
			),
		};
	}

	private async store<Result>(
		destinationId: string | null,
		run: (store: ObjectStore) => Promise<Result>
	): Promise<Result> {
		return destinationId
			? this.destinations.use(await this.destinations.find(destinationId), run)
			: run(this.objectStorage.storage());
	}
}
