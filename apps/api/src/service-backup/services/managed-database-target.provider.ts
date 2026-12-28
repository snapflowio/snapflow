/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import { DatabaseService } from '../../database/services/database.service';
import { DatabaseCredentialService } from '../../database/services/database-credential.service';
import type { Service } from '../../service/entities/service.entity';
import { volumeDatabaseData } from '../../volume/queries/volume-database-data.query';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import type {
	DatabaseSelection,
	DatabaseTarget,
	DatabaseTargetProvider,
} from '../types/database-target.types';

@Injectable()
export class ManagedDatabaseTargetProvider implements DatabaseTargetProvider {
	constructor(
		private readonly databases: DatabaseService,
		private readonly credentials: DatabaseCredentialService
	) {}

	async resolve(
		service: Service,
		{ serviceName, engine, databaseUser, databasePassword }: DatabaseSelection,
		manager: EntityManager
	): Promise<DatabaseTarget> {
		if (serviceName || engine || databaseUser || databasePassword) {
			throw SERVICE_BACKUP_ERRORS.selectionUnsupported();
		}
		const record = await this.databases.require(
			manager,
			service.organizationId,
			service.id
		);
		const { database } = record;
		const data = await volumeDatabaseData(manager, service.dataVolumeId);
		return {
			service,
			engine: database.engine,
			container: service.appName,
			databaseUser: database.databaseUser,
			secrets: this.credentials.secrets(record),
			defaultDatabaseName: database.databaseName,
			version: data?.version ?? null,
		};
	}

	async engine(
		{ id, organizationId }: Service,
		_container: string | undefined,
		manager: EntityManager
	): Promise<DatabaseEngine> {
		const { database } = await this.databases.require(
			manager,
			organizationId,
			id
		);
		return database.engine;
	}
}
