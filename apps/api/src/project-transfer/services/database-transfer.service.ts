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
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { unsupportedDatabaseFields } from '../../database/dto/database.dto';
import {
	type DatabaseRecord,
	DatabaseService,
} from '../../database/services/database.service';
import { DatabaseCredentialService } from '../../database/services/database-credential.service';
import { DatabaseExternalPortService } from '../../database/services/database-external-port.service';
import type { Service } from '../../service/entities/service.entity';
import type { ServiceCreationTarget } from '../../service/services/service.service';
import { PROJECT_TRANSFER_WARNING } from '../constants/project-transfer.constants';
import {
	type DatabaseBundle,
	databaseBundleSettingsSchema,
	type ImportedDatabase,
} from '../dto/project-bundle.dto';
import { portableSettings } from '../utils/exported-settings.util';

@Injectable()
export class DatabaseTransferService {
	constructor(
		private readonly databases: DatabaseService,
		private readonly credentials: DatabaseCredentialService,
		private readonly externalPorts: DatabaseExternalPortService
	) {}

	async export(
		{ organizationId, id }: Service,
		warnings: string[]
	): Promise<DatabaseBundle> {
		const record = await this.databases.findOne(organizationId, id);
		const { service, database } = record;
		const externalPort = await this.externalPorts.find(record);
		return {
			kind: ServiceKind.DATABASE,
			settings: databaseBundleSettingsSchema.parse({
				...portableSettings(service, warnings),
				image: database.image,
				rollbackActive: database.rollbackActive,
			}),
			definition: this.definition(record),
			env: this.databases.environment(record),
			externalPort: externalPort?.publishedPort ?? null,
		};
	}

	async import(
		manager: EntityManager,
		target: ServiceCreationTarget,
		{ settings, definition, env, externalPort }: ImportedDatabase,
		warnings: string[]
	): Promise<Service> {
		const record = await this.databases.add(manager, target, definition);
		const { service } = record;
		const owner = [service.organizationId, service.id] as const;
		await this.databases.saveEnvironment(...owner, { env });
		await this.databases.update(...owner, settings);
		if (externalPort === null) return service;
		await this.externalPorts.save(record, externalPort);
		const opened = await this.externalPorts.find(record);
		if (opened && opened.publishedPort !== externalPort) {
			warnings.push(
				PROJECT_TRANSFER_WARNING.portChanged(
					externalPort,
					service.name,
					opened.publishedPort
				)
			);
		}
		return service;
	}

	private definition(record: DatabaseRecord): DatabaseBundle['definition'] {
		const { service, database } = record;
		const { password, rootPassword } = this.credentials.secrets(record);
		const definition: DatabaseBundle['definition'] = {
			name: service.name,
			description: service.description,
			engine: database.engine,
			image: database.image,
			databaseName: database.databaseName ?? undefined,
			databaseUser: database.databaseUser,
			password,
			rootPassword: rootPassword ?? undefined,
			replicaSets: database.replicaSets,
			sqldNode: database.sqldNode ?? undefined,
			sqldPrimaryUrl: database.sqldPrimaryUrl ?? undefined,
			enableNamespaces: database.enableNamespaces,
		};
		for (const field of unsupportedDatabaseFields(database.engine)) {
			Object.assign(definition, { [field]: undefined });
		}
		return definition;
	}
}
