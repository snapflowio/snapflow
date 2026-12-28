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
import { BACKUP_ERRORS } from '../../backup/exceptions/backup.exception';
import {
	BackupFileService,
	type InspectedBackupFile,
} from '../../backup/services/backup-file.service';
import { claimRestore } from '../../backup/utils/restore-claim.util';
import { recordJob } from '../../backup/utils/run-job.util';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { isGzip } from '../../common/utils/gzip.util';
import { DATABASE_ENGINES } from '../../database/engines/database-engines';
import { Database } from '../../database/entities/database.entity';
import { parseDatabaseVersion } from '../../database/utils/database-version.util';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import { DeploymentRecordService } from '../../deployment/services/deployment-record.service';
import { isEncryptedObject } from '../../destination/utils/destination-object-key.util';
import { SERVICE_ERRORS } from '../../service/exceptions/service-rule.exception';
import { ServiceVolumeService } from '../../service/services/data/service-volume.service';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import { ServiceService } from '../../service/services/service.service';
import { volumeDatabaseData } from '../../volume/queries/volume-database-data.query';
import type { VolumeDatabaseData } from '../../volume/schemas/volume-database-data.schema';
import { WorkloadCommandService } from '../../workload/services/runtime/workload-command.service';
import { VOLUME_ARCHIVE_TITLE } from '../constants/volume-archive.constants';
import type {
	RestoreServiceVolumeDto,
	RestoreVolumeArchiveDto,
} from '../dto/volume-archive.dto';
import type { VolumeArchive } from '../entities/volume-archive.entity';
import { VOLUME_ARCHIVE_ERRORS } from '../exceptions/volume-archive.exception';

@Injectable()
export class VolumeRestoreService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly volumes: ServiceVolumeService,
		private readonly workloads: ServiceWorkloadService,
		private readonly commands: WorkloadCommandService,
		private readonly records: DeploymentRecordService,
		private readonly files: BackupFileService
	) {}

	async restoreBackup(
		context: OrganizationAuthContext,
		archive: VolumeArchive,
		{ file, volumeName }: RestoreVolumeArchiveDto
	): Promise<Deployment> {
		await this.files.assertOwned(archive, file);
		return this.restore(context, archive.serviceId, {
			destinationId: archive.destinationId,
			file,
			volumeName: volumeName ?? archive.volumeName,
		});
	}

	async restore(
		context: OrganizationAuthContext,
		serviceId: string,
		{ destinationId, file, volumeName }: RestoreServiceVolumeDto
	): Promise<Deployment> {
		const { organizationId } = context;
		const object = await this.files.inspectReachable(
			context,
			destinationId,
			file
		);
		return this.entityManager.transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				serviceId
			);
			const volume = await this.volumes.require(manager, service, volumeName);
			assertReadable(
				object,
				await manager.findOne(Database, { service: service.id }),
				await volumeDatabaseData(manager, service.dataVolumeId)
			);
			const workload = await this.workloads.started(service.id);
			if (!workload) throw SERVICE_ERRORS.notRunning();
			await claimRestore(manager, service.id, workload.id);
			const deployment = await this.records.start(manager, {
				organizationId,
				kind: DeploymentKind.VOLUME_RESTORE,
				owner: { kind: DeploymentOwnerKind.SERVICE, id: service.id },
				title: VOLUME_ARCHIVE_TITLE.RESTORE(volumeName),
			});
			const job = await this.commands.extractFromObject(
				workload.id,
				volume.path,
				await this.files.storedObject(object),
				{ manager }
			);
			await recordJob(manager, deployment, job);
			return deployment;
		});
	}
}

function assertReadable(
	{ metadata, objectKey, start }: InspectedBackupFile,
	database: Database | null,
	data: VolumeDatabaseData | null
): void {
	if (metadata[BACKUP_FILE_METADATA.KIND] === BACKUP_FILE_KIND.DATABASE) {
		throw BACKUP_ERRORS.fileKind(BACKUP_FILE_KIND.DATABASE);
	}
	if (!isEncryptedObject(objectKey) && !isGzip(start)) {
		throw VOLUME_ARCHIVE_ERRORS.fileFormat();
	}
	if (!database) return;
	if (metadata[BACKUP_FILE_METADATA.ENGINE] !== database.engine) {
		throw VOLUME_ARCHIVE_ERRORS.databaseFileRequired();
	}
	const from = parseDatabaseVersion(
		metadata[BACKUP_FILE_METADATA.VERSION] ?? ''
	);
	const to = parseDatabaseVersion(data?.version ?? '');
	const blocker =
		from && to && DATABASE_ENGINES[database.engine].upgradeBlocker(from, to);
	if (blocker) throw BACKUP_ERRORS.fileVersion(blocker);
}
