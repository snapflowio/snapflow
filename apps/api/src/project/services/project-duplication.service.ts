/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager, QueryOrder } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { Environment } from '../../environment/entities/environment.entity';
import { EnvironmentNotFoundException } from '../../environment/exceptions/environment-not-found.exception';
import { EnvironmentService } from '../../environment/services/environment.service';
import {
	type ProjectScope,
	scopeAllows,
} from '../../organization/utils/project-scope.util';
import { Service } from '../../service/entities/service.entity';
import { ServiceNotFoundException } from '../../service/exceptions/service-not-found.exception';
import { ServiceDuplicationService } from '../../service/services/relocation/service-duplication.service';
import { ServiceService } from '../../service/services/service.service';
import {
	newAppNames,
	type TextRenaming,
	textRenaming,
} from '../../service/utils/naming/app-name-renaming.util';
import type { DuplicateProjectDto } from '../dto/project.dto';
import { type CreatedProject, ProjectService } from './project.service';

@Injectable()
export class ProjectDuplicationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly projects: ProjectService,
		private readonly environments: EnvironmentService,
		private readonly services: ServiceService,
		private readonly serviceDuplication: ServiceDuplicationService
	) {}

	duplicate(
		organizationId: string,
		projectId: string,
		createdBy: string,
		input: DuplicateProjectDto,
		scope: ProjectScope
	): Promise<Environment> {
		return this.entityManager.transactional(async (manager) => {
			const project = await this.projects.require(
				manager,
				organizationId,
				projectId
			);
			const source = await this.environments.require(
				manager,
				organizationId,
				input.sourceEnvironmentId
			);
			if (
				source.projectId !== projectId ||
				!scopeAllows(scope, { projectId, environmentId: source.id })
			) {
				throw new EnvironmentNotFoundException();
			}
			const services = await this.selectedServices(
				manager,
				source,
				input,
				scope
			);
			const appNames = newAppNames(services.map(({ appName }) => appName));
			const target = input.targetEnvironmentId
				? await this.environments.requireInScope(
						manager,
						organizationId,
						input.targetEnvironmentId,
						scope
					)
				: await this.createTargetProject(
						manager,
						createdBy,
						input,
						{ project, environment: source },
						textRenaming(appNames)
					);
			await this.serviceDuplication.duplicate(manager, services, {
				environment: target,
				createdBy,
				appNames,
			});
			return target;
		});
	}

	private async selectedServices(
		manager: EntityManager,
		{ id: environmentId, organizationId, projectId }: Environment,
		{ includeServices, selectedServices }: DuplicateProjectDto,
		scope: ProjectScope
	): Promise<Service[]> {
		if (!includeServices) return [];
		if (!selectedServices) {
			const services = await manager.find(
				Service,
				{ environmentId, organizationId },
				{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
			);
			return services.filter(({ id: serviceId }) =>
				scopeAllows(scope, { projectId, environmentId, serviceId })
			);
		}
		const services: Service[] = [];
		for (const { id } of selectedServices) {
			const service = await this.services.require(manager, organizationId, id);
			if (
				service.environmentId !== environmentId ||
				!scopeAllows(scope, { projectId, environmentId, serviceId: id })
			) {
				throw new ServiceNotFoundException();
			}
			services.push(service);
		}
		return services;
	}

	private async createTargetProject(
		manager: EntityManager,
		createdBy: string,
		{ name, description }: DuplicateProjectDto,
		source: CreatedProject,
		rename: TextRenaming
	): Promise<Environment> {
		const { project } = source;
		const { environment } = await this.projects.createRecord(
			manager,
			project.organizationId,
			createdBy,
			{
				name,
				description,
				env: rename(this.projects.openEnv(project)),
				placementPolicy: project.placementPolicy,
			}
		);
		await this.environments.copyInto(
			manager,
			source.environment,
			environment,
			rename
		);
		return environment;
	}
}
