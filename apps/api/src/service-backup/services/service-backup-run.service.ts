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
	BACKUP_COMMAND_TIMEOUT_SECONDS,
	BACKUP_FILE_KIND,
	BACKUP_FILE_METADATA,
} from '../../backup/constants/backup.constants';
import { RecurringBackupRunService } from '../../backup/services/recurring-backup-run.service';
import {
	backupFolder,
	backupObjectKey,
} from '../../backup/utils/backup-object.util';
import { claimDatabaseDump } from '../../backup/utils/data-operation.util';
import { backupUploadLimit } from '../../backup/utils/upload-limit.util';
import {
	DeploymentRecordService,
	type DeploymentRecordStart,
} from '../../deployment/services/deployment-record.service';
import { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { OBJECT_CONTENT_TYPE } from '../../object-storage/constants/object-storage.constants';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import type { Workload } from '../../workload/entities/workload.entity';
import {
	type JobRecorder,
	WorkloadCommandService,
} from '../../workload/services/runtime/workload-command.service';
import { SERVICE_BACKUP_TITLE } from '../constants/service-backup.constants';
import { requireDatabaseDump } from '../dumps/database-dumps';
import { ServiceBackup } from '../entities/service-backup.entity';
import { DatabaseTargetService } from './database-target.service';

const FILE_LABEL_SEPARATOR = '-';

@Injectable()
export class ServiceBackupRunService extends RecurringBackupRunService<ServiceBackup> {
	readonly entity = ServiceBackup;

	constructor(
		entityManager: EntityManager,
		workloads: ServiceWorkloadService,
		records: DeploymentRecordService,
		runs: DeploymentRunService,
		private readonly targets: DatabaseTargetService,
		private readonly commands: WorkloadCommandService
	) {
		super(entityManager, workloads, records, runs);
	}

	protected find(
		manager: EntityManager,
		backupId: string
	): Promise<ServiceBackup> {
		return manager.findOneOrFail(ServiceBackup, { id: backupId });
	}

	protected record({
		id,
		organizationId,
		databaseName,
	}: ServiceBackup): DeploymentRecordStart {
		return {
			organizationId,
			kind: DeploymentKind.BACKUP,
			owner: { kind: DeploymentOwnerKind.SERVICE_BACKUP, id },
			title: SERVICE_BACKUP_TITLE.BACKUP(databaseName),
		};
	}

	protected claim(
		manager: EntityManager,
		{ id, serviceId }: ServiceBackup
	): Promise<boolean> {
		return claimDatabaseDump(manager, serviceId, id);
	}

	protected async dispatch(
		backup: ServiceBackup,
		workload: Workload,
		record: JobRecorder
	): Promise<void> {
		const manager = this.entityManager.fork();
		const { organizationId, serviceId, databaseName, customName } = backup;
		const { service, engine, container, version, databaseUser, secrets } =
			await this.targets.resolve(
				manager,
				organizationId,
				serviceId,
				this.targets.selection(backup)
			);
		const definition = requireDatabaseDump(engine);
		const dump = definition.dump({ databaseName, databaseUser, secrets });
		await this.commands.execToObject(
			workload.id,
			{
				...dump,
				container,
				timeoutSeconds: BACKUP_COMMAND_TIMEOUT_SECONDS,
			},
			{
				destinationId: backup.destinationId,
				objectKey: backupObjectKey({
					folder: backupFolder(backup.prefix, service.appName),
					appName: backup.appName,
					label: [databaseName, customName]
						.filter(Boolean)
						.join(FILE_LABEL_SEPARATOR),
					extension: definition.extension,
					createdAt: await databaseNow(manager),
				}),
				contentType: OBJECT_CONTENT_TYPE.DATABASE_BACKUP,
				maximumSizeBytes: await backupUploadLimit(manager, service),
				metadata: {
					[BACKUP_FILE_METADATA.KIND]: BACKUP_FILE_KIND.DATABASE,
					[BACKUP_FILE_METADATA.ENGINE]: engine,
					...(version ? { [BACKUP_FILE_METADATA.VERSION]: version } : {}),
				},
			},
			true,
			record
		);
	}
}
