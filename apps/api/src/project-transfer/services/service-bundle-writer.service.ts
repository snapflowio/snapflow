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
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import type { Environment } from '../../environment/entities/environment.entity';
import type { Service } from '../../service/entities/service.entity';
import type { ImportedService } from '../dto/project-bundle.dto';
import { ApplicationTransferService } from './application-transfer.service';
import { ComposeTransferService } from './compose-transfer.service';
import { DatabaseTransferService } from './database-transfer.service';
import { ServiceResourceTransferService } from './service-resource-transfer.service';

export interface ServiceBundleContext {
	manager: EntityManager;
	authContext: OrganizationAuthContext;
	tagIds: ReadonlyMap<string, string>;
	warnings: string[];
}

@Injectable()
export class ServiceBundleWriter {
	constructor(
		private readonly applications: ApplicationTransferService,
		private readonly composeProjects: ComposeTransferService,
		private readonly databases: DatabaseTransferService,
		private readonly resources: ServiceResourceTransferService
	) {}

	async write(
		context: ServiceBundleContext,
		environment: Environment,
		bundle: ImportedService
	): Promise<Service> {
		const service = await this.create(context, environment, bundle);
		await this.resources.import(
			context.manager,
			service,
			bundle.resources,
			context.tagIds,
			context.warnings
		);
		return service;
	}

	private create(
		{ manager, authContext, warnings }: ServiceBundleContext,
		environment: Environment,
		{ appName, configuration, ...identity }: ImportedService
	): Promise<Service> {
		const target = { environment, appName, createdBy: authContext.userId };
		switch (configuration.kind) {
			case ServiceKind.APPLICATION:
				return this.applications.import(
					manager,
					authContext,
					target,
					identity,
					configuration
				);
			case ServiceKind.COMPOSE:
				return this.composeProjects.import(
					manager,
					authContext,
					target,
					identity,
					configuration
				);
			case ServiceKind.DATABASE:
				return this.databases.import(manager, target, configuration, warnings);
		}
	}
}
