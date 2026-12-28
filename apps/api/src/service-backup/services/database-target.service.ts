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
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { Service } from '../../service/entities/service.entity';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { ServiceService } from '../../service/services/service.service';
import type { ServiceBackup } from '../entities/service-backup.entity';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import type {
	DatabaseSelection,
	DatabaseTarget,
	DatabaseTargetProvider,
} from '../types/database-target.types';
import { ComposeDatabaseTargetProvider } from './compose-database-target.provider';
import { ManagedDatabaseTargetProvider } from './managed-database-target.provider';

@Injectable()
export class DatabaseTargetService {
	constructor(
		private readonly services: ServiceService,
		private readonly cipher: ServiceSecretCipher,
		private readonly managed: ManagedDatabaseTargetProvider,
		private readonly compose: ComposeDatabaseTargetProvider
	) {}

	async resolve(
		manager: EntityManager,
		organizationId: string,
		serviceId: string,
		selection: DatabaseSelection
	): Promise<DatabaseTarget> {
		const service = await this.services.require(
			manager,
			organizationId,
			serviceId
		);
		return this.provider(service).resolve(service, selection, manager);
	}

	selection(backup: ServiceBackup): DatabaseSelection {
		return {
			serviceName: backup.serviceName,
			engine: backup.engine,
			databaseUser: backup.databaseUser,
			databasePassword: this.cipher.open(
				backup,
				ServiceSecretField.BACKUP_DATABASE_PASSWORD,
				backup.encryptedDatabasePassword
			),
		};
	}

	async engine(
		manager: EntityManager,
		serviceId: string,
		container: string | undefined
	): Promise<DatabaseEngine | null> {
		const service = await manager.findOneOrFail(Service, { id: serviceId });
		return this.provider(service).engine(service, container, manager);
	}

	private provider({ kind }: Service): DatabaseTargetProvider {
		switch (kind) {
			case ServiceKind.DATABASE:
				return this.managed;
			case ServiceKind.COMPOSE:
				return this.compose;
			case ServiceKind.APPLICATION:
				throw SERVICE_BACKUP_ERRORS.serviceUnsupported();
		}
	}
}
