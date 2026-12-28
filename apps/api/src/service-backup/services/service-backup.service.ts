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
import { Injectable, type NotFoundException } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { BackupPurgeService } from '../../backup/services/backup-purge.service';
import { RecurringBackupService } from '../../backup/services/recurring-backup.service';
import { DeploymentService } from '../../deployment/services/deployment.service';
import { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { ServiceService } from '../../service/services/service.service';
import { buildAppName } from '../../service/utils/naming/app-name.util';
import { SERVICE_BACKUP_APP_NAME_BASE } from '../constants/service-backup.constants';
import type {
	CreateServiceBackupDto,
	UpdateServiceBackupDto,
} from '../dto/service-backup.dto';
import { requireDatabaseDump } from '../dumps/database-dumps';
import { ServiceBackup } from '../entities/service-backup.entity';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import { resolveDatabaseName } from '../utils/database-name.util';
import { DatabaseTargetService } from './database-target.service';
import { ServiceBackupRunService } from './service-backup-run.service';

const DATABASE_FIELDS = [
	'databaseName',
	'serviceName',
	'engine',
	'databaseUser',
] as const;

@Injectable()
export class ServiceBackupService extends RecurringBackupService<ServiceBackup> {
	protected readonly entity = ServiceBackup;
	protected readonly runsOf = {
		ownerKind: DeploymentOwnerKind.SERVICE_BACKUP,
		kind: DeploymentKind.BACKUP,
	};

	constructor(
		entityManager: EntityManager,
		services: ServiceService,
		deployments: DeploymentService,
		runs: DeploymentRunService,
		purges: BackupPurgeService,
		backupRuns: ServiceBackupRunService,
		private readonly targets: DatabaseTargetService,
		private readonly cipher: ServiceSecretCipher
	) {
		super({ entityManager, services, deployments, runs, purges }, backupRuns);
	}

	create(
		organizationId: string,
		serviceId: string,
		{ databaseName, databasePassword, ...input }: CreateServiceBackupDto
	): Promise<ServiceBackup> {
		return this.add(
			organizationId,
			serviceId,
			input.destinationId,
			async (manager) => {
				const target = await this.targets.resolve(
					manager,
					organizationId,
					serviceId,
					{ ...input, databasePassword }
				);
				requireDatabaseDump(target.engine);
				const backup = Object.assign(new ServiceBackup(), {
					...input,
					id: randomUUID(),
					organizationId,
					serviceId,
					appName: buildAppName(SERVICE_BACKUP_APP_NAME_BASE),
					databaseName: resolveDatabaseName(target, databaseName),
					serviceName: input.serviceName ?? null,
					engine: input.serviceName ? target.engine : null,
					databaseUser: input.databaseUser ?? null,
				});
				this.savePassword(backup, databasePassword);
				return backup;
			}
		);
	}

	update(
		organizationId: string,
		backupId: string,
		{ databasePassword, ...input }: UpdateServiceBackupDto
	): Promise<ServiceBackup> {
		return this.change(
			organizationId,
			backupId,
			input,
			async (manager, backup) => {
				if (databasePassword !== undefined) {
					this.savePassword(backup, databasePassword);
				} else if (
					DATABASE_FIELDS.every((field) => input[field] === undefined)
				) {
					return;
				}
				const target = await this.targets.resolve(
					manager,
					organizationId,
					backup.serviceId,
					{
						...this.targets.selection(backup),
						engine: input.engine ?? (input.serviceName ? null : backup.engine),
					}
				);
				requireDatabaseDump(target.engine);
				resolveDatabaseName(target, backup.databaseName);
				backup.engine = backup.serviceName ? target.engine : null;
			}
		);
	}

	protected notFound(): NotFoundException {
		return SERVICE_BACKUP_ERRORS.notFound();
	}

	private savePassword(
		backup: ServiceBackup,
		password: string | null | undefined
	): void {
		backup.encryptedDatabasePassword = this.cipher.seal(
			backup,
			ServiceSecretField.BACKUP_DATABASE_PASSWORD,
			password ?? ''
		);
	}
}
