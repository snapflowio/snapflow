/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	PRODUCTION_ENVIRONMENT_DESCRIPTION,
	PRODUCTION_ENVIRONMENT_NAME,
} from '@snapflow/schemas/environment/constants/environment.constants';
import { DeployTarget } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import { containsPattern } from '../../common/utils/pagination/like-pattern.util';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	type ProjectScope,
	scopeAllows,
} from '../../organization/utils/project-scope.util';
import { Project } from '../../project/entities/project.entity';
import { ProjectNotFoundException } from '../../project/exceptions/project-not-found.exception';
import { assertEnvUnchanged } from '../../service/utils/env/expected-env.util';
import type { TextRenaming } from '../../service/utils/naming/app-name-renaming.util';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import {
	type CreateEnvironmentDto,
	type DuplicateEnvironmentDto,
	type EnvironmentDto,
	type EnvironmentSummaryDto,
	type ListEnvironmentsQueryDto,
	toEnvironmentDto,
	toEnvironmentSummaryDto,
	type UpdateEnvironmentDto,
} from '../dto/environment.dto';
import {
	DEFAULT_PLACEMENT_PREFERENCES,
	type PlacementPreferences,
} from '../dto/fields/placement-preferences.field';
import { Environment } from '../entities/environment.entity';
import { EnvironmentNotFoundException } from '../exceptions/environment-not-found.exception';
import { ENVIRONMENT_ERRORS } from '../exceptions/environment-rule.exception';
import {
	environmentMachine,
	environmentMachines,
} from '../queries/environment-machine.query';
import { environmentsHaveSandboxes } from '../queries/environment-sandbox.query';
import {
	environmentsHaveServices,
	resourceCounts,
} from '../queries/environment-service.query';
import { applyDeployTarget } from '../utils/environment-deploy-target.util';
import {
	environmentCreatedWebhook,
	environmentDeletedWebhook,
} from '../utils/environment-webhook.util';
import { EnvironmentEnvCipher } from './environment-env-cipher.service';

interface EnvironmentFields {
	organizationId: string;
	projectId: string;
	name: string;
	description: string | null;
	isDefault: boolean;
	createdBy: string;
	env: string;
	deployTarget: DeployTarget;
	machineId: string | null;
	acceptsContainerIsolation: boolean;
	placement: PlacementPreferences;
}

type CopiedEnvironment = Pick<
	EnvironmentFields,
	| 'env'
	| 'deployTarget'
	| 'machineId'
	| 'acceptsContainerIsolation'
	| 'placement'
>;

@Injectable()
export class EnvironmentService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly cipher: EnvironmentEnvCipher,
		private readonly memberAccess: MemberAccessService
	) {}

	async listByProject(
		organizationId: string,
		{ projectId, q }: ListEnvironmentsQueryDto,
		scope: ProjectScope
	): Promise<EnvironmentSummaryDto[]> {
		await this.requireProject(
			this.entityManager,
			organizationId,
			projectId,
			scope
		);
		const term = q?.trim();
		const environments = await this.entityManager.find(
			Environment,
			{
				organizationId,
				projectId,
				...(term
					? {
							$or: [
								{ name: { $ilike: containsPattern(term) } },
								{ description: { $ilike: containsPattern(term) } },
							],
						}
					: {}),
			},
			{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
		);
		const visible = environments.filter((environment) =>
			scopeAllows(scope, { projectId, environmentId: environment.id })
		);
		const [counts, machines] = await Promise.all([
			resourceCounts(this.entityManager, organizationId, [projectId], scope),
			environmentMachines(
				this.entityManager,
				visible.map(({ id }) => id)
			),
		]);
		return visible.map((environment) =>
			toEnvironmentSummaryDto(environment, {
				...counts.ofEnvironment(environment.id),
				machineId: machines.get(environment.id) ?? null,
			})
		);
	}

	findOne(organizationId: string, environmentId: string): Promise<Environment> {
		return this.require(this.entityManager, organizationId, environmentId);
	}

	async detail(environment: Environment): Promise<EnvironmentDto> {
		return toEnvironmentDto(environment, {
			env: this.cipher.open(environment),
			machineId: await environmentMachine(this.entityManager, environment.id),
		});
	}

	openEnv(environment: Environment): string {
		return this.cipher.open(environment);
	}

	async require(
		manager: EntityManager,
		organizationId: string,
		environmentId: string,
		lockMode?: LockMode
	): Promise<Environment> {
		const environment = await manager.findOne(
			Environment,
			{ id: environmentId, organizationId },
			lockMode ? { lockMode } : {}
		);
		if (!environment) throw new EnvironmentNotFoundException();
		return environment;
	}

	async requireInScope(
		manager: EntityManager,
		organizationId: string,
		environmentId: string,
		scope: ProjectScope
	): Promise<Environment> {
		const environment = await this.require(
			manager,
			organizationId,
			environmentId
		);
		if (
			!scopeAllows(scope, {
				projectId: environment.projectId,
				environmentId: environment.id,
			})
		) {
			throw new EnvironmentNotFoundException();
		}
		return environment;
	}

	create(
		organizationId: string,
		createdBy: string,
		input: CreateEnvironmentDto,
		scope: ProjectScope
	): Promise<Environment> {
		if (input.name === PRODUCTION_ENVIRONMENT_NAME) {
			throw ENVIRONMENT_ERRORS.nameReserved();
		}
		return this.entityManager.transactional(async (manager) => {
			await this.requireProject(
				manager,
				organizationId,
				input.projectId,
				scope
			);
			return this.insert(manager, {
				organizationId,
				projectId: input.projectId,
				name: input.name,
				description: input.description ?? null,
				isDefault: false,
				createdBy,
				env: '',
				deployTarget: DeployTarget.AUTO,
				machineId: null,
				acceptsContainerIsolation: false,
				placement: DEFAULT_PLACEMENT_PREFERENCES,
			});
		});
	}

	createProduction(
		manager: EntityManager,
		project: Project,
		createdBy: string
	): Promise<Environment> {
		return this.insert(manager, {
			organizationId: project.organizationId,
			projectId: project.id,
			name: PRODUCTION_ENVIRONMENT_NAME,
			description: PRODUCTION_ENVIRONMENT_DESCRIPTION,
			isDefault: true,
			createdBy,
			env: '',
			deployTarget: DeployTarget.AUTO,
			machineId: null,
			acceptsContainerIsolation: false,
			placement: DEFAULT_PLACEMENT_PREFERENCES,
		});
	}

	update(
		organizationId: string,
		environmentId: string,
		input: UpdateEnvironmentDto,
		scope: ProjectScope
	): Promise<Environment> {
		return this.entityManager.transactional(async (manager) => {
			const environment = await this.require(
				manager,
				organizationId,
				environmentId,
				LockMode.PESSIMISTIC_WRITE
			);
			if (input.name !== undefined) {
				if (environment.isDefault) {
					throw ENVIRONMENT_ERRORS.defaultNotRenamable();
				}
				await this.assertNameFree(
					manager,
					environment.projectId,
					input.name,
					environment.id
				);
				environment.name = input.name;
			}
			if (input.description !== undefined) {
				environment.description = input.description;
			}
			if (input.env !== undefined) {
				assertEnvUnchanged(this.cipher.open(environment), input.expectedEnv);
				this.cipher.seal(environment, input.env);
			}
			await applyDeployTarget(manager, environment, input, scope);
			await manager.flush();
			return environment;
		});
	}

	remove(organizationId: string, environmentId: string): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			const environment = await this.require(
				manager,
				organizationId,
				environmentId,
				LockMode.PESSIMISTIC_WRITE
			);
			if (environment.isDefault) {
				throw ENVIRONMENT_ERRORS.defaultNotDeletable();
			}
			if (await environmentsHaveServices(manager, [environment.id])) {
				throw ENVIRONMENT_ERRORS.hasServices();
			}
			if (await environmentsHaveSandboxes(manager, [environment.id])) {
				throw ENVIRONMENT_ERRORS.hasSandboxes();
			}
			await manager.remove(environment).flush();
			await publishWebhook(manager, environmentDeletedWebhook(environment));
		});
	}

	duplicate(
		organizationId: string,
		environmentId: string,
		createdBy: string,
		input: DuplicateEnvironmentDto
	): Promise<Environment> {
		return this.entityManager.transactional(async (manager) => {
			const source = await this.require(manager, organizationId, environmentId);
			return this.insert(manager, {
				organizationId,
				projectId: source.projectId,
				name: input.name,
				description: input.description || source.description,
				isDefault: false,
				createdBy,
				...this.copied(source),
			});
		});
	}

	async copyInto(
		manager: EntityManager,
		source: Environment,
		target: Environment,
		rename: TextRenaming
	): Promise<void> {
		const { env, ...fields } = this.copied(source);
		manager.assign(target, fields);
		this.cipher.seal(target, rename(env));
		await manager.flush();
	}

	private copied(source: Environment): CopiedEnvironment {
		const { deployTarget, machineId, acceptsContainerIsolation, placement } =
			source;
		return {
			env: this.cipher.open(source),
			deployTarget,
			machineId,
			acceptsContainerIsolation,
			placement,
		};
	}

	async relocate(
		manager: EntityManager,
		organizationId: string,
		environmentId: string,
		machineId: string | null,
		scope: ProjectScope
	): Promise<Environment> {
		const environment = await this.require(
			manager,
			organizationId,
			environmentId,
			LockMode.PESSIMISTIC_WRITE
		);
		environment.machineId = null;
		await applyDeployTarget(
			manager,
			environment,
			{
				deployTarget: machineId ? DeployTarget.MACHINE : DeployTarget.AUTO,
				machineId,
			},
			scope
		);
		await manager.flush();
		return environment;
	}

	private async insert(
		manager: EntityManager,
		{ env, ...fields }: EnvironmentFields
	): Promise<Environment> {
		await this.assertNameFree(manager, fields.projectId, fields.name);
		const environment = manager.create(Environment, {
			id: randomUUID(),
			...fields,
		});
		this.cipher.seal(environment, env);
		await manager.flush();
		await publishWebhook(manager, environmentCreatedWebhook(environment));
		await this.memberAccess.grantCreator(manager, {
			organizationId: fields.organizationId,
			userId: fields.createdBy,
			projectId: fields.projectId,
			environmentId: environment.id,
		});
		return environment;
	}

	private async assertNameFree(
		manager: EntityManager,
		projectId: string,
		name: string,
		exceptId?: string
	): Promise<void> {
		const existing = await manager.findOne(
			Environment,
			{ projectId, name, ...(exceptId ? { id: { $ne: exceptId } } : {}) },
			{ fields: ['id'] }
		);
		if (existing) throw ENVIRONMENT_ERRORS.nameTaken();
	}

	private async requireProject(
		manager: EntityManager,
		organizationId: string,
		projectId: string,
		scope: ProjectScope
	): Promise<void> {
		const project = await manager.findOne(
			Project,
			{ id: projectId, organizationId },
			{ fields: ['id'] }
		);
		if (!project || !scopeAllows(scope, { projectId })) {
			throw new ProjectNotFoundException();
		}
	}
}
