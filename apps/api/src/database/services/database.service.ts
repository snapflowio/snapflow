/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	DATABASE_ENGINE_PROFILES,
	type DatabaseEngineProfile,
} from '@snapflow/schemas/database/constants/database-engine.constants';
import { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import { SqldNode } from '@snapflow/schemas/database/enums/sqld-node.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { ServiceMountType } from '@snapflow/schemas/service/enums/service-mount-type.enum';
import { EnvironmentService } from '../../environment/services/environment.service';
import { type ProjectScope } from '../../organization/utils/project-scope.util';
import type { Service } from '../../service/entities/service.entity';
import { ServiceMount } from '../../service/entities/service-mount.entity';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { ServiceSettingsService } from '../../service/services/configuration/service-settings.service';
import { ServiceDataVolumeService } from '../../service/services/data/service-data-volume.service';
import {
	type ServiceCreationTarget,
	ServiceService,
} from '../../service/services/service.service';
import { assertEnvUnchanged } from '../../service/utils/env/expected-env.util';
import { buildAppName } from '../../service/utils/naming/app-name.util';
import { serviceUpdatedWebhook } from '../../service/utils/service-webhook.util';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import { DATABASE_DATA_MOUNT_NAME } from '../constants/database.constants';
import type {
	CreateDatabaseDto,
	DatabaseDefinition,
	SaveDatabaseEnvironmentDto,
	UpdateDatabaseDto,
} from '../dto/database.dto';
import { DATABASE_ENGINES } from '../engines/database-engines';
import { Database } from '../entities/database.entity';
import { DatabaseNotFoundException } from '../exceptions/database-not-found.exception';
import { newDatabasePassword } from '../utils/database-password.util';
import { tlsSupported } from '../utils/database-tls-state.util';
import { DatabaseTlsService } from './database-tls.service';

export interface DatabaseRecord {
	service: Service;
	database: Database;
}

@Injectable()
export class DatabaseService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly settings: ServiceSettingsService,
		private readonly environments: EnvironmentService,
		private readonly cipher: ServiceSecretCipher,
		private readonly dataVolumes: ServiceDataVolumeService,
		private readonly tls: DatabaseTlsService
	) {}

	create(
		organizationId: string,
		createdBy: string,
		input: CreateDatabaseDto,
		scope: ProjectScope
	): Promise<DatabaseRecord> {
		return this.entityManager.transactional(async (manager) => {
			const environment = await this.environments.requireInScope(
				manager,
				organizationId,
				input.environmentId,
				scope
			);
			return this.add(
				manager,
				{
					environment,
					appName: buildAppName(input.appName ?? input.name),
					createdBy,
				},
				input
			);
		});
	}

	async add(
		manager: EntityManager,
		target: ServiceCreationTarget,
		input: DatabaseDefinition
	): Promise<DatabaseRecord> {
		const service = await this.services.create(manager, {
			...target,
			kind: ServiceKind.DATABASE,
			name: input.name,
			description: input.description ?? null,
		});
		const engine = DATABASE_ENGINES[input.engine];
		service.healthCheck = engine.healthCheck;
		service.stopGracePeriodSeconds = engine.stopGracePeriodSeconds;
		manager.create(ServiceMount, {
			id: randomUUID(),
			organizationId: service.organizationId,
			serviceId: service.id,
			type: ServiceMountType.VOLUME,
			volumeName: DATABASE_DATA_MOUNT_NAME,
			filePath: null,
			content: null,
			mountPath: engine.dataPath,
			serviceName: null,
		});
		const database = this.newDatabase(service, input);
		await this.tls.ensure(manager, { service, database });
		await manager.persist(database).flush();
		if (input.dataVolumeGiB) {
			await this.dataVolumes.provision(manager, service, input.dataVolumeGiB);
		}
		return { service, database };
	}

	findOne(organizationId: string, databaseId: string): Promise<DatabaseRecord> {
		return this.require(this.entityManager, organizationId, databaseId);
	}

	update(
		organizationId: string,
		databaseId: string,
		input: UpdateDatabaseDto
	): Promise<DatabaseRecord> {
		return this.mutate(
			organizationId,
			databaseId,
			async ({ service, database }, manager) => {
				await this.settings.apply(manager, service, input);
				database.image = input.image ?? database.image;
				database.rollbackActive =
					input.rollbackActive ?? database.rollbackActive;
				if (
					input.tlsEnabled !== undefined &&
					input.tlsEnabled !== database.tlsEnabled
				) {
					await this.tls.enable(
						manager,
						{ service, database },
						input.tlsEnabled
					);
				}
			}
		);
	}

	saveEnvironment(
		organizationId: string,
		databaseId: string,
		{ env, expectedEnv }: SaveDatabaseEnvironmentDto
	): Promise<DatabaseRecord> {
		return this.mutate(organizationId, databaseId, (record) => {
			const { service } = record;
			assertEnvUnchanged(this.environment(record), expectedEnv);
			service.encryptedEnv = this.cipher.seal(
				service,
				ServiceSecretField.ENV,
				env
			);
		});
	}

	environment({ service }: DatabaseRecord): string {
		return this.cipher.open(
			service,
			ServiceSecretField.ENV,
			service.encryptedEnv
		);
	}

	async require(
		manager: EntityManager,
		organizationId: string,
		databaseId: string,
		lockMode?: LockMode
	): Promise<DatabaseRecord> {
		const service = await this.services.require(
			manager,
			organizationId,
			databaseId,
			lockMode
		);
		const database = await manager.findOne(Database, { service: service.id });
		if (!database) throw new DatabaseNotFoundException();
		return { service, database };
	}

	private newDatabase(service: Service, input: DatabaseDefinition): Database {
		const profile: DatabaseEngineProfile =
			DATABASE_ENGINE_PROFILES[input.engine];
		const database = new Database();
		database.service = service;
		database.engine = input.engine;
		database.image = input.image ?? profile.image;
		database.databaseName = input.databaseName ?? profile.databaseName;
		database.databaseUser = input.databaseUser ?? profile.user;
		database.encryptedPassword = this.cipher.seal(
			service,
			ServiceSecretField.DATABASE_PASSWORD,
			input.password ?? newDatabasePassword()
		);
		if (profile.rootPassword) {
			database.encryptedRootPassword = this.cipher.seal(
				service,
				ServiceSecretField.DATABASE_ROOT_PASSWORD,
				input.rootPassword ?? newDatabasePassword()
			);
		}
		database.replicaSets = input.replicaSets ?? false;
		database.tlsEnabled = tlsSupported(database);
		if (input.engine === DatabaseEngine.LIBSQL) {
			database.sqldNode = input.sqldNode ?? SqldNode.PRIMARY;
			database.sqldPrimaryUrl = input.sqldPrimaryUrl ?? null;
			database.enableNamespaces = input.enableNamespaces ?? false;
		}
		return database;
	}

	private mutate(
		organizationId: string,
		databaseId: string,
		change: (
			record: DatabaseRecord,
			manager: EntityManager
		) => void | Promise<void>
	): Promise<DatabaseRecord> {
		return this.entityManager.transactional(async (manager) => {
			const record = await this.require(
				manager,
				organizationId,
				databaseId,
				LockMode.PESSIMISTIC_WRITE
			);
			await change(record, manager);
			await manager.flush();
			await publishWebhook(manager, serviceUpdatedWebhook(record.service));
			return record;
		});
	}
}
