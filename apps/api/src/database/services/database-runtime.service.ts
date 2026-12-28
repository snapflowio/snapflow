/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ServiceConfigurationField } from '@snapflow/schemas/service/enums/service-configuration-field.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { Service } from '../../service/entities/service.entity';
import type { ServiceConfiguration } from '../../service/schemas/service-configuration.schema';
import { ServiceKindRegistry } from '../../service/services/service-kind.registry';
import type { ServiceRuntime } from '../../service/types/service-runtime.types';
import {
	keyedEntries,
	settingEntries,
} from '../../service/utils/service-configuration.util';
import { DATABASE_TLS_PATHS } from '../constants/database-tls.constants';
import { DATABASE_ENGINES } from '../engines/database-engines';
import { Database } from '../entities/database.entity';
import { databaseTlsMounts } from '../utils/database-launch.util';
import { tlsServed } from '../utils/database-tls-state.util';
import { type DatabaseRecord, DatabaseService } from './database.service';
import { DatabaseCredentialService } from './database-credential.service';
import { DatabaseTlsService } from './database-tls.service';

@Injectable()
export class DatabaseRuntimeService implements OnModuleInit {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly kinds: ServiceKindRegistry,
		private readonly databases: DatabaseService,
		private readonly credentials: DatabaseCredentialService,
		private readonly tls: DatabaseTlsService
	) {}

	onModuleInit(): void {
		this.kinds.registerSource(ServiceKind.DATABASE, async (service) =>
			this.configuration({
				service,
				database: await this.entityManager
					.fork()
					.findOneOrFail(Database, { service: service.id }),
			})
		);
		this.kinds.registerRuntime(ServiceKind.DATABASE, (service) =>
			this.runtime(service)
		);
	}

	configuration(record: DatabaseRecord): ServiceConfiguration {
		const { database } = record;
		return [
			...settingEntries({
				[ServiceConfigurationField.DOCKER_IMAGE]: database.image,
			}),
			...keyedEntries(
				ServiceConfigurationField.MOUNTS,
				new Map(
					tlsServed(record)
						? [[DATABASE_TLS_PATHS.CERTIFICATE, database.tlsCertificate]]
						: []
				)
			),
		];
	}

	private runtime(service: Service): Promise<ServiceRuntime> {
		return this.entityManager
			.fork()
			.transactional(async (manager): Promise<ServiceRuntime> => {
				const record = await this.databases.require(
					manager,
					service.organizationId,
					service.id,
					LockMode.PESSIMISTIC_READ
				);
				const engine = DATABASE_ENGINES[record.database.engine];
				const secrets = this.credentials.secrets(record);
				const pending = engine.changePassword
					? null
					: this.credentials.pending(record);
				const files = await this.tls.files(manager, record);
				const runtime = engine.runtime(
					record.database,
					{ ...secrets, password: pending?.password ?? secrets.password },
					files !== null
				);
				return files
					? { ...runtime, mounts: databaseTlsMounts(files) }
					: runtime;
			});
	}
}
