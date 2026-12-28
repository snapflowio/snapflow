/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { type FilterQuery, LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { apiError } from '../../common/utils/error/api-error.util';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { containsPattern } from '../../common/utils/pagination/like-pattern.util';
import { toEnvironmentSummaryDto } from '../../environment/dto/environment.dto';
import { Environment } from '../../environment/entities/environment.entity';
import { environmentCountsByProject } from '../../environment/queries/environment-count.query';
import { environmentMachines } from '../../environment/queries/environment-machine.query';
import { environmentsHaveSandboxes } from '../../environment/queries/environment-sandbox.query';
import {
	environmentsHaveServices,
	resourceCounts,
} from '../../environment/queries/environment-service.query';
import { EnvironmentService } from '../../environment/services/environment.service';
import {
	type ProjectScope,
	scopeAllows,
	scopedProjectIds,
} from '../../organization/utils/project-scope.util';
import { assertEnvUnchanged } from '../../service/utils/env/expected-env.util';
import { organizationHasTags } from '../../tag/queries/linked-tag.query';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import { DEFAULT_PLACEMENT_POLICY } from '../dto/fields/placement-policy.field';
import {
	type CreateProjectDto,
	type ListProjectsQueryDto,
	type ProjectDto,
	type ProjectSummaryDto,
	toProjectDto,
	toProjectSummaryDto,
	type UpdateProjectDto,
} from '../dto/project.dto';
import { Project } from '../entities/project.entity';
import { ProjectTag } from '../entities/project-tag.entity';
import { ProjectErrorCode } from '../enums/project-error-code.enum';
import { ProjectNotFoundException } from '../exceptions/project-not-found.exception';
import { placementViolations } from '../queries/project-placement-violation.query';
import { tagsByProject } from '../queries/project-tag.query';
import {
	projectCreatedWebhook,
	projectDeletedWebhook,
} from '../utils/project-webhook.util';
import { ProjectEnvCipher } from './project-env-cipher.service';

export interface CreatedProject {
	project: Project;
	environment: Environment;
}

function projectFilters({
	q,
	name,
	description,
}: ListProjectsQueryDto): FilterQuery<Project>[] {
	const filters: FilterQuery<Project>[] = [];
	const term = q?.trim();
	if (term) {
		filters.push({
			$or: [
				{ name: { $ilike: containsPattern(term) } },
				{ description: { $ilike: containsPattern(term) } },
			],
		});
	}
	if (name?.trim()) {
		filters.push({ name: { $ilike: containsPattern(name.trim()) } });
	}
	if (description?.trim()) {
		filters.push({
			description: { $ilike: containsPattern(description.trim()) },
		});
	}
	return filters;
}

@Injectable()
export class ProjectService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly cipher: ProjectEnvCipher,
		private readonly environments: EnvironmentService
	) {}

	async list(
		organizationId: string,
		query: ListProjectsQueryDto,
		scope: ProjectScope
	): Promise<CursorPage<ProjectSummaryDto>> {
		const projectIds = scopedProjectIds(scope);
		const page = await findCursorPage(this.entityManager, Project, {
			where: {
				$and: [
					{ organizationId },
					...(projectIds ? [{ id: { $in: projectIds } }] : []),
					...projectFilters(query),
				],
			},
			orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
			limit: query.limit,
			cursor: query.cursor,
		});
		const pageProjectIds = page.items.map(({ id }) => id);
		const [tags, counts, environmentCounts] = await Promise.all([
			tagsByProject(this.entityManager, pageProjectIds),
			resourceCounts(this.entityManager, organizationId, pageProjectIds, scope),
			environmentCountsByProject(
				this.entityManager,
				organizationId,
				pageProjectIds,
				scope
			),
		]);
		return {
			...page,
			items: page.items.map((project) =>
				toProjectSummaryDto(project, {
					tags: tags.get(project.id) ?? [],
					...counts.ofProject(project.id),
					environmentCount: environmentCounts.get(project.id) ?? 0,
				})
			),
		};
	}

	findOne(organizationId: string, projectId: string): Promise<Project> {
		return this.require(this.entityManager, organizationId, projectId);
	}

	openEnv(project: Project): string {
		return this.cipher.open(project);
	}

	async detail(project: Project, scope: ProjectScope): Promise<ProjectDto> {
		const { id, organizationId } = project;
		const [tags, environments, counts, violations] = await Promise.all([
			tagsByProject(this.entityManager, [id]),
			this.entityManager.find(
				Environment,
				{ projectId: id },
				{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
			),
			resourceCounts(this.entityManager, organizationId, [id], scope),
			placementViolations(this.entityManager, project),
		]);
		const machines = await environmentMachines(
			this.entityManager,
			environments.map((environment) => environment.id)
		);
		return toProjectDto(project, {
			tags: tags.get(id) ?? [],
			env: this.openEnv(project),
			placementViolations: violations.filter(({ environmentId, serviceId }) =>
				scopeAllows(scope, { projectId: id, environmentId, serviceId })
			),
			...counts.ofProject(id),
			environments: environments
				.filter((environment) =>
					scopeAllows(scope, { projectId: id, environmentId: environment.id })
				)
				.map((environment) =>
					toEnvironmentSummaryDto(environment, {
						...counts.ofEnvironment(environment.id),
						machineId: machines.get(environment.id) ?? null,
					})
				),
		});
	}

	async require(
		manager: EntityManager,
		organizationId: string,
		projectId: string,
		lockMode?: LockMode
	): Promise<Project> {
		const project = await manager.findOne(
			Project,
			{ id: projectId, organizationId },
			lockMode ? { lockMode } : {}
		);
		if (!project) throw new ProjectNotFoundException();
		return project;
	}

	create(
		organizationId: string,
		createdBy: string,
		input: CreateProjectDto
	): Promise<Project> {
		return this.entityManager.transactional(async (manager) => {
			const { project } = await this.createRecord(
				manager,
				organizationId,
				createdBy,
				input
			);
			return project;
		});
	}

	async createRecord(
		manager: EntityManager,
		organizationId: string,
		createdBy: string,
		input: CreateProjectDto
	): Promise<CreatedProject> {
		const project = manager.create(Project, {
			id: randomUUID(),
			organizationId,
			name: input.name,
			description: input.description ?? null,
			placementPolicy: input.placementPolicy ?? DEFAULT_PLACEMENT_POLICY,
			createdBy,
		});
		this.cipher.seal(project, input.env ?? '');
		await manager.flush();
		if (input.tagIds) await this.assignTags(manager, project, input.tagIds);
		await publishWebhook(manager, projectCreatedWebhook(project));
		const environment = await this.environments.createProduction(
			manager,
			project,
			createdBy
		);
		return { project, environment };
	}

	update(
		organizationId: string,
		projectId: string,
		input: UpdateProjectDto
	): Promise<Project> {
		return this.entityManager.transactional(async (manager) => {
			const project = await this.require(
				manager,
				organizationId,
				projectId,
				LockMode.PESSIMISTIC_WRITE
			);
			if (input.name !== undefined) project.name = input.name;
			if (input.description !== undefined) {
				project.description = input.description;
			}
			if (input.placementPolicy !== undefined) {
				project.placementPolicy = input.placementPolicy;
			}
			if (input.env !== undefined) {
				assertEnvUnchanged(this.cipher.open(project), input.expectedEnv);
				this.cipher.seal(project, input.env);
			}
			await manager.flush();
			if (input.tagIds) await this.assignTags(manager, project, input.tagIds);
			return project;
		});
	}

	remove(organizationId: string, projectId: string): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			const project = await this.require(
				manager,
				organizationId,
				projectId,
				LockMode.PESSIMISTIC_WRITE
			);
			const environments = await manager.find(
				Environment,
				{ projectId: project.id },
				{
					fields: ['id'],
					orderBy: { id: QueryOrder.ASC },
					lockMode: LockMode.PESSIMISTIC_WRITE,
				}
			);
			const environmentIds = environments.map(({ id }) => id);
			if (await environmentsHaveServices(manager, environmentIds)) {
				throw new ConflictException(
					apiError(
						ProjectErrorCode.HAS_SERVICES,
						'Cannot delete project: it has active services. Delete all services first.'
					)
				);
			}
			if (await environmentsHaveSandboxes(manager, environmentIds)) {
				throw new ConflictException(
					apiError(
						ProjectErrorCode.HAS_SANDBOXES,
						'Cannot delete project: it has sandboxes. Delete them or move them out of the project first.'
					)
				);
			}
			await manager.remove(project).flush();
			await publishWebhook(manager, projectDeletedWebhook(project));
		});
	}

	replaceTags(
		organizationId: string,
		projectId: string,
		tagIds: readonly string[]
	): Promise<Project> {
		return this.entityManager.transactional(async (manager) => {
			const project = await this.require(
				manager,
				organizationId,
				projectId,
				LockMode.PESSIMISTIC_WRITE
			);
			await this.assignTags(manager, project, tagIds);
			return project;
		});
	}

	private async assignTags(
		manager: EntityManager,
		{ id: projectId, organizationId }: Project,
		tagIds: readonly string[]
	): Promise<void> {
		const uniqueTagIds = [...new Set(tagIds)];
		if (!(await organizationHasTags(manager, organizationId, uniqueTagIds))) {
			throw new NotFoundException(
				apiError(
					ProjectErrorCode.TAGS_NOT_FOUND,
					'One or more tags not found in your organization'
				)
			);
		}
		await manager.nativeDelete(ProjectTag, { projectId });
		for (const tagId of uniqueTagIds) {
			manager.create(ProjectTag, { id: randomUUID(), projectId, tagId });
		}
		await manager.flush();
	}
}
