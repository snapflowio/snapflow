/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { DATABASE_IMPORT_MAXIMUM_BYTES } from '@snapflow/schemas/backup/constants/backup.constants';
import { errorMessage } from '../../common/utils/error/error.util';
import { addDays, addSeconds } from '../../common/utils/time.util';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import {
	OBJECT_CONTENT_TYPE,
	PRESIGNED_URL_LIFETIME_SECONDS,
} from '../../object-storage/constants/object-storage.constants';
import { ObjectInspectionService } from '../../object-storage/services/object-inspection.service';
import {
	ObjectStorageService,
	type StoredObject,
} from '../../object-storage/services/object-storage.service';
import type { ObjectInspection } from '../../object-storage/types/object-inspection.types';
import {
	DATABASE_IMPORT_KEY_PREFIX,
	DATABASE_IMPORT_ORGANIZATION_MAXIMUM_BYTES,
	DATABASE_IMPORT_RETENTION_DAYS,
	SERVICE_BACKUP_TITLE,
} from '../constants/service-backup.constants';
import type {
	CreateDatabaseImportDto,
	DatabaseImportDto,
	StartDatabaseImportDto,
} from '../dto/database-restore.dto';
import { requireDatabaseDump } from '../dumps/database-dumps';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import { importJobsFinished } from '../queries/finished-import.query';
import type { InspectedDump } from '../types/database-dump.types';
import type { DatabaseTarget } from '../types/database-target.types';
import { resolveDatabaseName } from '../utils/database-name.util';
import { DatabaseRestoreService } from './database-restore.service';
import { DatabaseTargetService } from './database-target.service';

interface KeptUpload extends StoredObject {
	importing: boolean;
}

@Injectable()
export class DatabaseImportService {
	private readonly logger = new Logger(DatabaseImportService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly targets: DatabaseTargetService,
		private readonly restores: DatabaseRestoreService,
		private readonly storage: ObjectStorageService,
		private readonly inspections: ObjectInspectionService
	) {}

	async create(
		organizationId: string,
		serviceId: string,
		{ sizeBytes, ...selection }: CreateDatabaseImportDto
	): Promise<DatabaseImportDto> {
		const { engine } = await this.targets.resolve(
			this.entityManager,
			organizationId,
			serviceId,
			selection
		);
		requireDatabaseDump(engine);
		await this.assertStorageLeft(organizationId, sizeBytes);
		const importId = randomUUID();
		const lifetime = PRESIGNED_URL_LIFETIME_SECONDS.DATABASE_IMPORT;
		const url = await this.storage.createUpload(
			importKey(organizationId, serviceId, importId),
			OBJECT_CONTENT_TYPE.DATABASE_IMPORT,
			lifetime,
			sizeBytes
		);
		return {
			importId,
			url,
			contentType: OBJECT_CONTENT_TYPE.DATABASE_IMPORT,
			expiresAt: addSeconds(new Date(), lifetime).toISOString(),
		};
	}

	async start(
		organizationId: string,
		serviceId: string,
		importId: string,
		{ databaseName, replaceExisting, ...selection }: StartDatabaseImportDto
	): Promise<Deployment> {
		const target = await this.targets.resolve(
			this.entityManager,
			organizationId,
			serviceId,
			selection
		);
		resolveDatabaseName(target, databaseName);
		const objectKey = importKey(organizationId, serviceId, importId);
		const object = await this.inspections.inspect(
			this.storage.storage(),
			objectKey
		);
		if (!object) throw SERVICE_BACKUP_ERRORS.importNotUploaded();
		await this.assertStorageLeft(organizationId);
		const dump = await this.inspect(target, objectKey, object);
		return this.restores.load(organizationId, serviceId, {
			selection,
			databaseName,
			replaceExisting,
			title: SERVICE_BACKUP_TITLE.IMPORT,
			source: {
				destinationId: null,
				objectKey,
				sizeBytes: object.sizeBytes,
			},
			dump,
		});
	}

	private async discard(objectKey: string): Promise<void> {
		try {
			await this.storage.deleteObjects([objectKey]);
		} catch (error) {
			this.logger.warn(
				`Could not delete the imported dump ${objectKey}; the hourly cleanup retries it: ${errorMessage(error)}`
			);
		}
	}

	async sweep(): Promise<void> {
		const expired = addDays(new Date(), -DATABASE_IMPORT_RETENTION_DAYS);
		const kept: KeptUpload[] = [];
		for await (const page of this.storage.listObjectPages(
			DATABASE_IMPORT_KEY_PREFIX
		)) {
			const finished = await importJobsFinished(
				this.entityManager.fork(),
				page.map(({ key }) => key),
				expired
			);
			const unused: string[] = [];
			for (const upload of page) {
				const done = finished.get(upload.key);
				if (done ?? upload.lastModified < expired) {
					unused.push(upload.key);
				} else {
					kept.push({ ...upload, importing: done === false });
				}
			}
			await this.storage.deleteObjects(unused);
		}
		const keptByOwner = Map.groupBy(kept, ({ key }) => importOwner(key));
		for (const [organizationId, uploads] of keptByOwner) {
			const excess = uploadsOverLimit(uploads);
			if (excess.length === 0) continue;
			await this.storage.deleteObjects(excess);
			this.logger.warn(
				`Deleted ${excess.length} database imports of organization ${organizationId} above its storage limit`
			);
		}
	}

	private async assertStorageLeft(
		organizationId: string,
		addedBytes = 0
	): Promise<void> {
		let total = addedBytes;
		for await (const page of this.storage.listObjectPages(
			importKeyPrefix(organizationId)
		)) {
			for (const { sizeBytes } of page) total += sizeBytes;
		}
		if (total > DATABASE_IMPORT_ORGANIZATION_MAXIMUM_BYTES) {
			throw SERVICE_BACKUP_ERRORS.importStorageFull();
		}
	}

	private async inspect(
		target: DatabaseTarget,
		objectKey: string,
		object: ObjectInspection
	): Promise<InspectedDump> {
		try {
			if (object.sizeBytes > DATABASE_IMPORT_MAXIMUM_BYTES) {
				throw SERVICE_BACKUP_ERRORS.importTooLarge();
			}
			return this.restores.inspect(target, objectKey, object);
		} catch (error) {
			if (error instanceof BadRequestException) await this.discard(objectKey);
			throw error;
		}
	}
}

function importKeyPrefix(organizationId: string): string {
	return `${DATABASE_IMPORT_KEY_PREFIX}${organizationId}/`;
}

function importKey(
	organizationId: string,
	serviceId: string,
	importId: string
): string {
	return `${importKeyPrefix(organizationId)}${serviceId}/${importId}`;
}

function importOwner(objectKey: string): string {
	const [organizationId] = objectKey
		.slice(DATABASE_IMPORT_KEY_PREFIX.length)
		.split('/');
	return organizationId;
}

function uploadsOverLimit(uploads: readonly KeptUpload[]): string[] {
	let total = 0;
	return uploads
		.toSorted(
			(left, right) =>
				left.lastModified.getTime() - right.lastModified.getTime()
		)
		.flatMap(({ key, sizeBytes, importing }) => {
			total += sizeBytes;
			return !importing && total > DATABASE_IMPORT_ORGANIZATION_MAXIMUM_BYTES
				? [key]
				: [];
		});
}
