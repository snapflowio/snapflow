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
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import {
	BACKUP_FILE_KIND,
	BACKUP_FILE_METADATA,
} from '../../backup/constants/backup.constants';
import { RecurringBackupRunService } from '../../backup/services/recurring-backup-run.service';
import {
	backupFolder,
	backupObjectKey,
} from '../../backup/utils/backup-object.util';
import { claimServiceData } from '../../backup/utils/data-operation.util';
import { backupUploadLimit } from '../../backup/utils/upload-limit.util';
import { Database } from '../../database/entities/database.entity';
import {
	DeploymentRecordService,
	type DeploymentRecordStart,
} from '../../deployment/services/deployment-record.service';
import { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { OBJECT_CONTENT_TYPE } from '../../object-storage/constants/object-storage.constants';
import { Service } from '../../service/entities/service.entity';
import { ServiceVolumeService } from '../../service/services/data/service-volume.service';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import { volumeDatabaseData } from '../../volume/queries/volume-database-data.query';
import type { Workload } from '../../workload/entities/workload.entity';
import {
	type JobRecorder,
	WorkloadCommandService,
} from '../../workload/services/runtime/workload-command.service';
import {
	VOLUME_ARCHIVE_EXTENSION,
	VOLUME_ARCHIVE_TITLE,
} from '../constants/volume-archive.constants';
import { VolumeArchive } from '../entities/volume-archive.entity';

@Injectable()
export class VolumeArchiveRunService extends RecurringBackupRunService<VolumeArchive> {
	readonly entity = VolumeArchive;

	constructor(
		entityManager: EntityManager,
		workloads: ServiceWorkloadService,
		records: DeploymentRecordService,
		runs: DeploymentRunService,
		private readonly commands: WorkloadCommandService,
		private readonly volumes: ServiceVolumeService
	) {
		super(entityManager, workloads, records, runs);
	}

	protected find(
		manager: EntityManager,
		archiveId: string
	): Promise<VolumeArchive> {
		return manager.findOneOrFail(VolumeArchive, { id: archiveId });
	}

	protected record({
		id,
		organizationId,
		volumeName,
	}: VolumeArchive): DeploymentRecordStart {
		return {
			organizationId,
			kind: DeploymentKind.VOLUME_ARCHIVE,
			owner: { kind: DeploymentOwnerKind.VOLUME_ARCHIVE, id },
			title: VOLUME_ARCHIVE_TITLE.BACKUP(volumeName),
		};
	}

	protected claim(
		manager: EntityManager,
		{ serviceId }: VolumeArchive
	): Promise<boolean> {
		return claimServiceData(manager, serviceId);
	}

	protected async dispatch(
		archive: VolumeArchive,
		workload: Workload,
		record: JobRecorder
	): Promise<void> {
		const manager = this.entityManager.fork();
		const { serviceId, volumeName } = archive;
		const service = await manager.findOneOrFail(Service, { id: serviceId });
		const volume = await this.volumes.require(manager, service, volumeName);
		const database = await manager.findOne(Database, { service: serviceId });
		const data = await volumeDatabaseData(manager, service.dataVolumeId);
		await this.commands.archiveToObject(
			workload.id,
			volume.path,
			{
				destinationId: archive.destinationId,
				objectKey: backupObjectKey({
					folder: backupFolder(archive.prefix, service.appName),
					appName: archive.appName,
					label: volumeName,
					extension: VOLUME_ARCHIVE_EXTENSION,
					createdAt: await databaseNow(manager),
				}),
				contentType: OBJECT_CONTENT_TYPE.VOLUME_ARCHIVE,
				maximumSizeBytes: await backupUploadLimit(manager, service),
				metadata: {
					[BACKUP_FILE_METADATA.KIND]: BACKUP_FILE_KIND.VOLUME,
					...(database
						? { [BACKUP_FILE_METADATA.ENGINE]: database.engine }
						: {}),
					...(data?.version
						? { [BACKUP_FILE_METADATA.VERSION]: data.version }
						: {}),
				},
			},
			archive.turnOff,
			record
		);
	}
}
