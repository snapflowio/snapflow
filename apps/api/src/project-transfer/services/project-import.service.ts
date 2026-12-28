/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { EnvVarAccessService } from '../../auth/services/env-var-access.service';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { DomainHostService } from '../../domain/services/domain-host.service';
import { EnvironmentService } from '../../environment/services/environment.service';
import { UNRESTRICTED_PROJECT_SCOPE } from '../../organization/utils/project-scope.util';
import { Project } from '../../project/entities/project.entity';
import {
	type CreatedProject,
	ProjectService,
} from '../../project/services/project.service';
import { TagService } from '../../tag/services/tag.service';
import { IMPORTED_PROJECT_PREFIX } from '../constants/project-transfer.constants';
import {
	type ImportedEnvironment,
	type ImportedProject,
	projectBundleSchema,
} from '../dto/project-bundle.dto';
import type {
	ImportedProjectDto,
	ImportProjectDto,
} from '../dto/project-transfer.dto';
import { PROJECT_TRANSFER_ERRORS } from '../exceptions/project-transfer.exception';
import { importedEnvs } from '../utils/imported-envs.util';
import { withNewNames } from '../utils/imported-names.util';
import { openProjectFile, parseFileJson } from '../utils/project-file.util';
import {
	type ServiceBundleContext,
	ServiceBundleWriter,
} from './service-bundle-writer.service';

@Injectable()
export class ProjectImportService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly envVars: EnvVarAccessService,
		private readonly projects: ProjectService,
		private readonly environments: EnvironmentService,
		private readonly tags: TagService,
		private readonly hosts: DomainHostService,
		private readonly writer: ServiceBundleWriter
	) {}

	async open({ file, passphrase }: ImportProjectDto): Promise<ImportedProject> {
		const bundle = projectBundleSchema.safeParse(
			parseFileJson(await openProjectFile(file, passphrase))
		);
		if (!bundle.success) throw PROJECT_TRANSFER_ERRORS.fileInvalid();
		return bundle.data;
	}

	async import(
		authContext: OrganizationAuthContext,
		input: ImportProjectDto
	): Promise<ImportedProjectDto> {
		const bundle = withNewNames(await this.open(input), (appName) =>
			this.hosts.generate({ appName })
		);
		await this.envVars.assertSecretsUsable(
			authContext,
			[],
			importedEnvs(bundle)
		);
		return this.entityManager.transactional(async (manager) => {
			const context: ServiceBundleContext = {
				manager,
				authContext,
				tagIds: await this.tagIds(authContext.organizationId, bundle),
				warnings: [...bundle.warnings],
			};
			const created = await this.createProject(context, bundle.project);
			for (const environment of bundle.environments) {
				await this.importEnvironment(context, created, environment);
			}
			return {
				projectId: created.project.id,
				projectName: created.project.name,
				warnings: context.warnings,
			};
		});
	}

	private async createProject(
		{ manager, authContext, tagIds }: ServiceBundleContext,
		{
			name,
			description,
			env,
			placementPolicy,
			tags,
		}: ImportedProject['project']
	): Promise<CreatedProject> {
		const { organizationId, userId } = authContext;
		const taken = await manager.count(Project, { organizationId, name });
		const created = await this.projects.createRecord(
			manager,
			organizationId,
			userId,
			{
				name: taken > 0 ? `${IMPORTED_PROJECT_PREFIX}${name}` : name,
				description: description ?? undefined,
				env,
				placementPolicy,
			}
		);
		await this.projects.replaceTags(
			organizationId,
			created.project.id,
			tags.flatMap((tag) => tagIds.get(tag.name) ?? [])
		);
		return created;
	}

	private async importEnvironment(
		context: ServiceBundleContext,
		{ project, environment: production }: CreatedProject,
		{ name, isDefault, services, ...settings }: ImportedEnvironment
	): Promise<void> {
		const { organizationId, userId } = context.authContext;
		const { id } = isDefault
			? production
			: await this.environments.create(
					organizationId,
					userId,
					{ projectId: project.id, name },
					UNRESTRICTED_PROJECT_SCOPE
				);
		const environment = await this.environments.update(
			organizationId,
			id,
			settings,
			UNRESTRICTED_PROJECT_SCOPE
		);
		for (const bundle of services) {
			await this.writer.write(context, environment, bundle);
		}
	}

	private async tagIds(
		organizationId: string,
		{ project, environments }: ImportedProject
	): Promise<ReadonlyMap<string, string>> {
		const existing = await this.tags.list(organizationId);
		const ids = new Map(existing.map(({ name, id }) => [name, id]));
		const serviceTags = environments.flatMap(({ services }) =>
			services.flatMap(({ resources }) => resources.tags)
		);
		for (const tag of [...project.tags, ...serviceTags]) {
			if (ids.has(tag.name)) continue;
			const { id } = await this.tags.create(organizationId, tag);
			ids.set(tag.name, id);
		}
		return ids;
	}
}
