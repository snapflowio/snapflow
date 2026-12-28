/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { APPLICATION_LIMITS } from '@snapflow/schemas/application/constants/application.constants';
import { addSeconds } from '../../common/utils/time.util';
import { buildContextObjectKey } from '../../object-storage/constants/build-context.constants';
import {
	OBJECT_CONTENT_TYPE,
	PRESIGNED_URL_LIFETIME_SECONDS,
} from '../../object-storage/constants/object-storage.constants';
import { ObjectInspectionService } from '../../object-storage/services/object-inspection.service';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import { ZIP_ARCHIVE_SIGNATURE } from '../constants/application-source.constants';
import type {
	CreateDropUploadDto,
	DropUploadDto,
} from '../dto/application-source.dto';
import { APPLICATION_SOURCE_ERRORS } from '../exceptions/application-source.exception';

@Injectable()
export class ApplicationDropService {
	constructor(
		private readonly storage: ObjectStorageService,
		private readonly inspections: ObjectInspectionService
	) {}

	async createUpload(
		organizationId: string,
		{ hash, sizeBytes }: CreateDropUploadDto
	): Promise<DropUploadDto> {
		const lifetime = PRESIGNED_URL_LIFETIME_SECONDS.DROP_ARCHIVE;
		const url = await this.storage.createUpload(
			buildContextObjectKey(organizationId, hash),
			OBJECT_CONTENT_TYPE.DROP_ARCHIVE,
			lifetime,
			sizeBytes
		);
		return {
			url,
			contentType: OBJECT_CONTENT_TYPE.DROP_ARCHIVE,
			expiresAt: addSeconds(new Date(), lifetime).toISOString(),
		};
	}

	async assertUploaded(organizationId: string, hash: string): Promise<void> {
		const archive = await this.inspections.inspect(
			this.storage.storage(),
			buildContextObjectKey(organizationId, hash)
		);
		if (!archive) throw APPLICATION_SOURCE_ERRORS.dropNotUploaded();
		if (archive.sizeBytes > APPLICATION_LIMITS.DROP_ARCHIVE_BYTES) {
			throw APPLICATION_SOURCE_ERRORS.dropTooLarge();
		}
		if (
			!ZIP_ARCHIVE_SIGNATURE.every(
				(byte, index) => archive.start[index] === byte
			)
		) {
			throw APPLICATION_SOURCE_ERRORS.dropNotZip();
		}
	}
}
