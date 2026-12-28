/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import type { Service } from '../../service/entities/service.entity';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import type { ComposeDatabaseDto } from '../dto/database-target.dto';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import type {
	DatabaseSelection,
	DatabaseTarget,
	DatabaseTargetProvider,
} from '../types/database-target.types';
import {
	containerDatabase,
	selectedAccount,
} from '../utils/container-database.util';
import { imageDatabaseEngine } from '../utils/database-image.util';

@Injectable()
export class ComposeDatabaseTargetProvider implements DatabaseTargetProvider {
	constructor(private readonly workloads: ServiceWorkloadService) {}

	async list(composeId: string): Promise<ComposeDatabaseDto[]> {
		const containers = await this.workloads.currentContainers(composeId);
		return containers.flatMap(({ name, image, env }) => {
			const engine = imageDatabaseEngine(image);
			return engine
				? [
						{
							serviceName: name,
							engine,
							databaseName: containerDatabase(engine, env).defaultDatabaseName,
						},
					]
				: [];
		});
	}

	async resolve(
		service: Service,
		selection: DatabaseSelection
	): Promise<DatabaseTarget> {
		const { serviceName } = selection;
		if (!serviceName) throw SERVICE_BACKUP_ERRORS.serviceNameRequired();
		const container = await this.workloads.currentContainer(
			service.id,
			serviceName
		);
		if (!container) {
			throw SERVICE_BACKUP_ERRORS.composeServiceNotDeployed(serviceName);
		}
		const engine = selection.engine ?? imageDatabaseEngine(container.image);
		if (!engine) throw SERVICE_BACKUP_ERRORS.engineRequired(serviceName);
		const database = containerDatabase(engine, container.env);
		const account = selectedAccount(database, selection);
		if (!account) throw SERVICE_BACKUP_ERRORS.credentialsMissing(serviceName);
		return {
			...account,
			service,
			engine,
			container: container.name,
			defaultDatabaseName: database.defaultDatabaseName,
			version: null,
		};
	}

	async engine(
		{ id }: Service,
		container: string | undefined
	): Promise<DatabaseEngine | null> {
		const running =
			container && (await this.workloads.currentContainer(id, container));
		return running ? imageDatabaseEngine(running.image) : null;
	}
}
