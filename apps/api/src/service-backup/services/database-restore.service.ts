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
import type { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import { databaseEngineSchema } from '@snapflow/schemas/database/enums/database-engine.enum';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import {
	BACKUP_COMMAND_TIMEOUT_SECONDS,
	BACKUP_FILE_KIND,
	BACKUP_FILE_METADATA,
} from '../../backup/constants/backup.constants';
import { BACKUP_ERRORS } from '../../backup/exceptions/backup.exception';
import { BackupFileService } from '../../backup/services/backup-file.service';
import { claimRestore } from '../../backup/utils/restore-claim.util';
import { recordJob } from '../../backup/utils/run-job.util';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import { DeploymentRecordService } from '../../deployment/services/deployment-record.service';
import type { StoredJobObject } from '../../machine-job/types/stored-job-payload.types';
import type { ObjectInspection } from '../../object-storage/types/object-inspection.types';
import { SERVICE_ERRORS } from '../../service/exceptions/service-rule.exception';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import { WorkloadCommandService } from '../../workload/services/runtime/workload-command.service';
import { SERVICE_BACKUP_TITLE } from '../constants/service-backup.constants';
import type { RestoreDatabaseDto } from '../dto/database-restore.dto';
import type { RestoreServiceBackupDto } from '../dto/service-backup.dto';
import { DATABASE_DUMPS, requireDatabaseDump } from '../dumps/database-dumps';
import type { ServiceBackup } from '../entities/service-backup.entity';
import type { InspectedDump } from '../types/database-dump.types';
import type {
	DatabaseSelection,
	DatabaseTarget,
} from '../types/database-target.types';
import { resolveDatabaseName } from '../utils/database-name.util';
import { assertDumpVersion, inspectDump } from '../utils/dump-inspection.util';
import { DatabaseTargetService } from './database-target.service';

export interface DatabaseLoad {
	selection: DatabaseSelection;
	databaseName: string | undefined;
	replaceExisting: boolean;
	title: (databaseName: string) => string;
	source: StoredJobObject;
	dump: InspectedDump;
}

type DatabaseRestore = Omit<RestoreDatabaseDto, keyof DatabaseSelection> &
	DatabaseSelection;

@Injectable()
export class DatabaseRestoreService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly targets: DatabaseTargetService,
		private readonly workloads: ServiceWorkloadService,
		private readonly commands: WorkloadCommandService,
		private readonly records: DeploymentRecordService,
		private readonly files: BackupFileService
	) {}

	async restoreBackup(
		context: OrganizationAuthContext,
		backup: ServiceBackup,
		input: RestoreServiceBackupDto
	): Promise<Deployment> {
		await this.files.assertOwned(backup, input.file);
		return this.restore(context, backup.serviceId, {
			...input,
			...this.targets.selection(backup),
			destinationId: backup.destinationId,
			databaseName: input.databaseName ?? backup.databaseName,
		});
	}

	async restore(
		context: OrganizationAuthContext,
		serviceId: string,
		{
			destinationId,
			file,
			databaseName,
			replaceExisting,
			...selection
		}: DatabaseRestore
	): Promise<Deployment> {
		const { organizationId } = context;
		const target = await this.targets.resolve(
			this.entityManager,
			organizationId,
			serviceId,
			selection
		);
		resolveDatabaseName(target, databaseName);
		const object = await this.files.inspectReachable(
			context,
			destinationId,
			file
		);
		return this.load(organizationId, serviceId, {
			selection,
			databaseName,
			replaceExisting,
			title: SERVICE_BACKUP_TITLE.RESTORE,
			dump: this.inspect(target, file, object),
			source: await this.files.storedObject(object),
		});
	}

	inspect(
		{ engine, version }: DatabaseTarget,
		objectKey: string,
		object: ObjectInspection
	): InspectedDump {
		const definition = requireDatabaseDump(engine);
		if (
			object.metadata[BACKUP_FILE_METADATA.KIND] === BACKUP_FILE_KIND.VOLUME
		) {
			throw BACKUP_ERRORS.fileKind(BACKUP_FILE_KIND.VOLUME);
		}
		const source = recordedEngine(object);
		if (source && source !== engine) {
			throw BACKUP_ERRORS.fileEngine(
				DATABASE_DUMPS[source]?.label ?? source,
				definition.label
			);
		}
		const dump = inspectDump(definition, objectKey, object);
		assertDumpVersion(definition, dump, version);
		return dump;
	}

	load(
		organizationId: string,
		serviceId: string,
		{
			selection,
			databaseName,
			replaceExisting,
			title,
			source,
			dump,
		}: DatabaseLoad
	): Promise<Deployment> {
		return this.entityManager.transactional(async (manager) => {
			const target = await this.targets.resolve(
				manager,
				organizationId,
				serviceId,
				selection
			);
			const { service, engine, container, databaseUser, secrets } = target;
			const restoredName = resolveDatabaseName(target, databaseName);
			const workload = await this.workloads.ready(service.id);
			if (!workload) throw SERVICE_ERRORS.notRunning();
			await claimRestore(manager, service.id, workload.id);
			const deployment = await this.records.start(manager, {
				organizationId,
				kind: DeploymentKind.RESTORE,
				owner: { kind: DeploymentOwnerKind.SERVICE, id: service.id },
				title: title(restoredName),
			});
			const job = await this.commands.execFromObject(
				workload.id,
				{
					...requireDatabaseDump(engine).restore({
						format: dump.format,
						databaseName: restoredName,
						databaseUser,
						secrets,
						replaceExisting,
						grantAccess: restoredName !== target.defaultDatabaseName,
					}),
					container,
					timeoutSeconds: BACKUP_COMMAND_TIMEOUT_SECONDS,
				},
				source,
				dump.compressed,
				{ manager }
			);
			await recordJob(manager, deployment, job);
			return deployment;
		});
	}
}

function recordedEngine({ metadata }: ObjectInspection): DatabaseEngine | null {
	const engine = databaseEngineSchema.safeParse(
		metadata[BACKUP_FILE_METADATA.ENGINE]
	);
	return engine.success ? engine.data : null;
}
