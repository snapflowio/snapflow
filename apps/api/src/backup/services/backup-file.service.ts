/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import type { Destination } from '../../destination/entities/destination.entity';
import { DestinationService } from '../../destination/services/destination.service';
import { DestinationObjectService } from '../../destination/services/destination-object.service';
import type {
	DestinationFile,
	DestinationFilePage,
} from '../../destination/types/destination.types';
import { isEncryptedObject } from '../../destination/utils/destination-object-key.util';
import type { StoredJobObject } from '../../machine-job/types/stored-job-payload.types';
import type { ObjectInspection } from '../../object-storage/types/object-inspection.types';
import { MemberAccessService } from '../../organization/services/member-access.service';
import { Service } from '../../service/entities/service.entity';
import { BACKUP_FILES_LIST_LIMIT } from '../constants/backup.constants';
import type { RecurringBackup } from '../entities/recurring-backup.entity';
import { BACKUP_ERRORS } from '../exceptions/backup.exception';
import {
	backupFolder,
	isOwnedFile,
	ownedFilePrefix,
	parentFolderName,
	splitFileSearch,
} from '../utils/backup-object.util';

export interface InspectedBackupFile extends ObjectInspection {
	destination: Destination;
	objectKey: string;
}

type FileFilter = (file: Pick<DestinationFile, 'key'>) => boolean;

@Injectable()
export class BackupFileService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly destinations: DestinationService,
		private readonly objects: DestinationObjectService,
		private readonly memberAccess: MemberAccessService
	) {}

	async list(
		backup: RecurringBackup,
		search: string | undefined
	): Promise<DestinationFilePage> {
		const prefix = await this.ownedPrefix(backup);
		return this.objects.list(await this.destinationOf(backup), {
			prefix,
			search,
			matches: ({ key }) => isOwnedFile(prefix, key),
			limit: BACKUP_FILES_LIST_LIMIT,
		});
	}

	async downloadUrl(
		backup: RecurringBackup,
		objectKey: string
	): Promise<string> {
		await this.assertOwned(backup, objectKey);
		const destination = await this.destinationOf(backup);
		await this.inspect(destination, objectKey);
		return this.objects.downloadUrl(destination, objectKey);
	}

	async assertOwned(backup: RecurringBackup, objectKey: string): Promise<void> {
		if (!isOwnedFile(await this.ownedPrefix(backup), objectKey)) {
			throw BACKUP_ERRORS.fileNotFound();
		}
	}

	async listReachable(
		context: OrganizationAuthContext,
		destinationId: string,
		search = ''
	): Promise<DestinationFilePage> {
		const { prefix, term } = splitFileSearch(search);
		return this.objects.list(
			await this.destinations.findOne(context.organizationId, destinationId),
			{
				prefix,
				search: term,
				matches: await this.reachable(context),
				limit: BACKUP_FILES_LIST_LIMIT,
			}
		);
	}

	async inspectReachable(
		context: OrganizationAuthContext,
		destinationId: string,
		objectKey: string
	): Promise<InspectedBackupFile> {
		const reachable = await this.reachable(context);
		if (!reachable({ key: objectKey })) throw BACKUP_ERRORS.fileNotFound();
		return this.inspect(
			await this.destinations.findOne(context.organizationId, destinationId),
			objectKey
		);
	}

	async storedObject({
		destination,
		objectKey,
		sizeBytes,
		start,
	}: InspectedBackupFile): Promise<StoredJobObject> {
		return {
			destinationId: destination.id,
			objectKey,
			sizeBytes,
			...(isEncryptedObject(objectKey)
				? {
						sealedFileKey: await this.objects.sealFileKey(destination, start),
					}
				: {}),
		};
	}

	private async inspect(
		destination: Destination,
		objectKey: string
	): Promise<InspectedBackupFile> {
		const inspection = await this.objects.inspect(destination, objectKey);
		if (!inspection) throw BACKUP_ERRORS.fileNotFound();
		return { ...inspection, destination, objectKey };
	}

	private destinationOf({
		organizationId,
		destinationId,
	}: RecurringBackup): Promise<Destination> {
		return this.destinations.findOne(organizationId, destinationId);
	}

	private async ownedPrefix({
		serviceId,
		prefix,
		appName,
	}: RecurringBackup): Promise<string> {
		const service = await this.entityManager.findOneOrFail(
			Service,
			{ id: serviceId },
			{ fields: ['appName'] }
		);
		return ownedFilePrefix(backupFolder(prefix, service.appName), appName);
	}

	private async reachable(
		context: OrganizationAuthContext
	): Promise<FileFilter> {
		const serviceIds = await this.memberAccess.scopedServiceIds(context);
		if (!serviceIds) return () => true;
		const services = await this.entityManager.find(
			Service,
			{ id: { $in: serviceIds } },
			{ fields: ['appName'] }
		);
		const folders = new Set(services.map(({ appName }) => appName));
		return ({ key }) => folders.has(parentFolderName(key) ?? '');
	}
}
