/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { chunks } from '../../common/utils/array-chunks.util';
import { addMilliseconds } from '../../common/utils/time.util';
import {
	BUILD_CONTEXT_REUPLOAD_AGE_DAYS,
	buildContextObjectKey,
} from '../constants/build-context.constants';
import {
	MAXIMUM_KEYS_PER_UPLOAD_CREDENTIAL,
	UPLOAD_CREDENTIAL_LIFETIME_SECONDS,
} from '../constants/object-storage-credential.constants';
import type {
	BuildContextUploadDto,
	BuildContextUploadsDto,
} from '../dto/build-context-upload.dto';
import {
	normalizeBuildContextHashes,
	ObjectStorageService,
} from './object-storage.service';
import { ObjectStorageCredentialService } from './object-storage-credential.service';

@Injectable()
export class BuildContextUploadService {
	constructor(
		private readonly objectStorage: ObjectStorageService,
		private readonly credentials: ObjectStorageCredentialService
	) {}

	async createUploads(
		organizationId: string,
		contextHashes: readonly string[]
	): Promise<BuildContextUploadsDto> {
		const targets = normalizeBuildContextHashes(contextHashes).map((hash) => ({
			hash,
			key: buildContextObjectKey(organizationId, hash),
		}));
		const existing = await this.objectStorage.existingObjects(
			targets.map(({ key }) => key),
			addMilliseconds(
				new Date(),
				-BUILD_CONTEXT_REUPLOAD_AGE_DAYS * MILLISECONDS_PER_DAY
			)
		);
		const missingKeys = targets
			.map(({ key }) => key)
			.filter((key) => !existing.has(key));
		const credentials = await this.issueCredentials(missingKeys);
		return {
			...this.objectStorage.location(),
			uploads: targets.map((target) => ({
				...target,
				exists: existing.has(target.key),
				credential: credentials.get(target.key),
			})),
		};
	}

	private async issueCredentials(
		keys: readonly string[]
	): Promise<ReadonlyMap<string, BuildContextUploadDto['credential']>> {
		const issued = await Promise.all(
			chunks(keys, MAXIMUM_KEYS_PER_UPLOAD_CREDENTIAL).map(async (group) => {
				const { expiresAt, ...credential } = await this.credentials.issueUpload(
					{
						keys: group,
						ttlSeconds: UPLOAD_CREDENTIAL_LIFETIME_SECONDS.BUILD_CONTEXT,
					}
				);
				return group.map(
					(key) =>
						[
							key,
							{ ...credential, expiresAt: expiresAt.toISOString() },
						] as const
				);
			})
		);
		return new Map(issued.flat());
	}
}
