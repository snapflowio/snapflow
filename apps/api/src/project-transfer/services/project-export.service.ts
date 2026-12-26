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
import { DeployTarget } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { Environment } from '../../environment/entities/environment.entity';
import { EnvironmentService } from '../../environment/services/environment.service';
import { MemberAccessService } from '../../organization/services/member-access.service';
import { scopeAllows } from '../../organization/utils/project-scope.util';
import { tagsByProject } from '../../project/queries/project-tag.query';
import { ProjectService } from '../../project/services/project.service';
import { Service } from '../../service/entities/service.entity';
import { ServiceNotFoundException } from '../../service/exceptions/service-not-found.exception';
import {
	PROJECT_TRANSFER_LIMITS,
	PROJECT_TRANSFER_WARNING,
} from '../constants/project-transfer.constants';
import {
	type EnvironmentBundle,
	projectBundleSchema,
	type ServiceBundle,
	type ServiceBundleConfiguration,
} from '../dto/project-bundle.dto';
import type {
	ExportProjectDto,
	ProjectFileDto,
} from '../dto/project-transfer.dto';
import { PROJECT_TRANSFER_ERRORS } from '../exceptions/project-transfer.exception';
import { exportedTags } from '../utils/exported-tag.util';
import { projectFileName, sealProjectFile } from '../utils/project-file.util';
import { ApplicationTransferService } from './application-transfer.service';
import { ComposeTransferService } from './compose-transfer.service';
import { DatabaseTransferService } from './database-transfer.service';
import { ServiceResourceTransferService } from './service-resource-transfer.service';

const CREATION_ORDER = {
	orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC },
} as const;

@Injectable()
export class ProjectExportService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly memberAccess: MemberAccessService,
		private readonly projects: ProjectService,
		private readonly environments: EnvironmentService,
		private readonly applications: ApplicationTransferService,
		private readonly composeProjects: ComposeTransferService,
		private readonly databases: DatabaseTransferService,
		private readonly resources: ServiceResourceTransferService
	) {}

	async export(
		authContext: OrganizationAuthContext,
		projectId: string,
		{ serviceIds, passphrase }: ExportProjectDto
	): Promise<ProjectFileDto> {
		const project = await this.projects.findOne(
			authContext.organizationId,
			projectId
		);
		const { name, description, placementPolicy } = project;
		const tags = await tagsByProject(this.entityManager, [projectId]);
		const exportedAt = new Date().toISOString();
		const warnings: string[] = [];
		const bundle = projectBundleSchema.parse({
			exportedAt,
			project: {
				name,
				description,
				env: this.projects.openEnv(project),
				placementPolicy,
				tags: exportedTags(tags.get(projectId) ?? []),
			},
			environments: await this.exportEnvironments(
				authContext,
				projectId,
				serviceIds,
				warnings
			),
			warnings,
		});
		const content = JSON.stringify(bundle);
		if (Buffer.byteLength(content) > PROJECT_TRANSFER_LIMITS.CONTENT_BYTES) {
			throw PROJECT_TRANSFER_ERRORS.tooLarge();
		}
		return {
			fileName: projectFileName(name, exportedAt),
			content: await sealProjectFile(content, passphrase),
		};
	}

	private async exportEnvironments(
		authContext: OrganizationAuthContext,
		projectId: string,
		serviceIds: readonly string[] | undefined,
		warnings: string[]
	): Promise<EnvironmentBundle[]> {
		const { organizationId } = authContext;
		const scope = await this.memberAccess.scopeOf(authContext);
		const environments = (
			await this.entityManager.find(
				Environment,
				{ organizationId, projectId },
				CREATION_ORDER
			)
		).filter(({ id }) => scopeAllows(scope, { projectId, environmentId: id }));
		const services = (
			await this.entityManager.find(
				Service,
				{
					organizationId,
					environmentId: { $in: environments.map(({ id }) => id) },
					...(serviceIds && { id: { $in: [...serviceIds] } }),
				},
				CREATION_ORDER
			)
		).filter(({ id, environmentId }) =>
			scopeAllows(scope, { projectId, environmentId, serviceId: id })
		);
		if (serviceIds && services.length !== new Set(serviceIds).size) {
			throw new ServiceNotFoundException();
		}
		if (
			services.length > PROJECT_TRANSFER_LIMITS.SERVICES ||
			environments.length > PROJECT_TRANSFER_LIMITS.ENVIRONMENTS
		) {
			throw PROJECT_TRANSFER_ERRORS.tooLarge();
		}
		const bundles: EnvironmentBundle[] = [];
		for (const environment of environments) {
			if (environment.deployTarget === DeployTarget.MACHINE) {
				warnings.push(
					PROJECT_TRANSFER_WARNING.machineNotIncluded(environment.name)
				);
			}
			bundles.push({
				name: environment.name,
				description: environment.description ?? '',
				isDefault: environment.isDefault,
				env: this.environments.openEnv(environment),
				placement: environment.placement,
				services: await this.exportServices(
					services.filter(
						({ environmentId }) => environmentId === environment.id
					),
					warnings
				),
			});
		}
		return bundles;
	}

	private async exportServices(
		services: readonly Service[],
		warnings: string[]
	): Promise<ServiceBundle[]> {
		const bundles: ServiceBundle[] = [];
		for (const service of services) {
			bundles.push({
				name: service.name,
				description: service.description,
				appName: service.appName,
				resources: await this.resources.export(service),
				configuration: await this.configuration(service, warnings),
			});
		}
		return bundles;
	}

	private configuration(
		service: Service,
		warnings: string[]
	): Promise<ServiceBundleConfiguration> {
		switch (service.kind) {
			case ServiceKind.APPLICATION:
				return this.applications.export(service, warnings);
			case ServiceKind.COMPOSE:
				return this.composeProjects.export(service, warnings);
			case ServiceKind.DATABASE:
				return this.databases.export(service, warnings);
		}
	}
}
