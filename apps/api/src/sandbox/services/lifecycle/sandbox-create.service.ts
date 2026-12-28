/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { OrganizationAccessService } from '../../../auth/services/organization-access.service';
import { AccessDeniedException } from '../../../common/exceptions/access-denied.exception';
import type { OrganizationAuthContext } from '../../../common/types/organization-auth-context.types';
import { apiError } from '../../../common/utils/error/api-error.util';
import { isUniqueViolation } from '../../../common/utils/error/database-error.util';
import { placementFailure } from '../../../environment/utils/placement-failure.util';
import type { EnvironmentTarget } from '../../../organization/queries/environment-target.query';
import { WorkloadApiKeyBudgetService } from '../../../workload/services/admission/workload-api-key-budget.service';
import { WorkloadImageCreateService } from '../../../workload/services/lifecycle/workload-image-create.service';
import { canUseManagedSecrets } from '../../../workload/utils/runtime/managed-secrets-permission.util';
import { attributeToApiKey } from '../../../workload/utils/workload-api-key.util';
import type { CreateSandboxDto } from '../../dto/create-sandbox.dto';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxErrorCode } from '../../enums/sandbox-error-code.enum';
import { sandboxCreateQuote } from '../../utils/sandbox-quote.util';
import {
	SandboxAdmissionService,
	type SandboxCreation,
	sandboxWorkloadDefinition,
} from '../admission/sandbox-admission.service';
import { SandboxVariableService } from '../admission/sandbox-variable.service';
import { SANDBOX_DETAIL_POPULATE } from '../core/sandbox.service';
import {
	environmentGone,
	SandboxEnvironmentService,
} from '../core/sandbox-environment.service';

@Injectable()
export class SandboxCreateService {
	constructor(
		private readonly organizationAccess: OrganizationAccessService,
		private readonly environments: SandboxEnvironmentService,
		private readonly variables: SandboxVariableService,
		private readonly apiKeyBudgets: WorkloadApiKeyBudgetService,
		private readonly admission: SandboxAdmissionService,
		private readonly workloads: WorkloadImageCreateService
	) {}

	async authorize(
		authContext: OrganizationAuthContext,
		dto: CreateSandboxDto,
		callerAddress: string | undefined
	): Promise<SandboxCreation> {
		const secretsAllowed = await canUseManagedSecrets(
			this.organizationAccess,
			authContext
		);
		if (dto.secretEnv?.length && !secretsAllowed) {
			throw new AccessDeniedException();
		}
		return {
			dto,
			organizationId: authContext.organizationId,
			principal: authContext.principal,
			callerAddress,
			environment: await this.environments.requireTarget(
				authContext,
				dto.environmentId
			),
			variables: await this.variables.resolve(authContext, dto, secretsAllowed),
		};
	}

	async create(
		manager: EntityManager,
		authContext: OrganizationAuthContext,
		creation: SandboxCreation
	): Promise<Sandbox> {
		const { dto, environment } = creation;
		try {
			return environment && dto.joinEnvironmentNetwork
				? await this.createJoined(manager, authContext, creation, environment)
				: await this.insert(manager, authContext, creation);
		} catch (error) {
			throw environmentGone(error);
		}
	}

	private async createJoined(
		manager: EntityManager,
		authContext: OrganizationAuthContext,
		creation: SandboxCreation,
		environment: EnvironmentTarget
	): Promise<Sandbox> {
		const placement = await this.environments.place(manager, environment);
		const { request } = placement;
		try {
			const sandbox = await this.insert(manager, authContext, {
				...creation,
				dto: { ...creation.dto, placement: request },
			});
			await this.environments.pinPlaced(manager, sandbox, placement);
			return sandbox;
		} catch (error) {
			throw placementFailure(error, { request });
		}
	}

	private async insert(
		manager: EntityManager,
		authContext: OrganizationAuthContext,
		creation: SandboxCreation
	): Promise<Sandbox> {
		const { dto, callerAddress } = creation;
		await this.apiKeyBudgets.assertCreate(
			manager,
			authContext,
			sandboxCreateQuote(dto),
			callerAddress
		);
		const sandbox = await this.persist(manager, creation);
		await attributeToApiKey(manager, sandbox.workload, authContext.credential);
		return sandbox;
	}

	private async persist(
		manager: EntityManager,
		creation: SandboxCreation
	): Promise<Sandbox> {
		const { dto, organizationId, callerAddress } = creation;
		try {
			const workload = await this.workloads.create({
				definition: sandboxWorkloadDefinition(dto, organizationId),
				snapshot: dto.snapshot,
				build: dto.buildInfo && {
					info: dto.buildInfo,
					gpuTypes: dto.gpuType,
				},
				resources: dto,
				placement: dto.placement,
				environmentId: creation.environment?.id,
				waitForPlacement: !dto.joinEnvironmentNetwork,
				callerAddress,
				volumes: dto.volumes,
				prepare: (created) => this.admission.sealVariables(created, creation),
				manager,
				attributes: { 'sandbox.mode': dto.mode },
				persistRelated: (persistManager, created) =>
					this.admission.persistCreated(persistManager, created, creation),
			});
			return await manager.findOneOrFail(
				Sandbox,
				{ workload: workload.id },
				{ populate: SANDBOX_DETAIL_POPULATE }
			);
		} catch (error) {
			if (!isUniqueViolation(error)) throw error;
			throw new ConflictException(
				apiError(
					SandboxErrorCode.NAME_TAKEN,
					`A sandbox named ${dto.name} already exists. Choose another name.`
				)
			);
		}
	}
}
