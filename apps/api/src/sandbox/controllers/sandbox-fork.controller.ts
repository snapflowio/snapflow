/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Body,
	Controller,
	Get,
	Headers,
	HttpCode,
	HttpStatus,
	Param,
	Post,
	Query,
	Res,
	UseGuards,
} from '@nestjs/common';
import {
	ApiBearerAuth,
	ApiHeader,
	ApiOperation,
	ApiParam,
	ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import { OrganizationAccessService } from '../../auth/services/organization-access.service';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import { ThrottlerScope } from '../../common/decorators/throttler-scope.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import { ApiPaymentRequiredResponse } from '../decorators/api-payment-required-response.decorator';
import {
	type ForkSandboxDto,
	forkSandboxSchema,
} from '../dto/fork-sandbox.dto';
import {
	type ListSandboxForksQueryDto,
	listSandboxForksQuerySchema,
} from '../dto/list-sandbox-forks.dto';
import {
	type SandboxDto,
	type SandboxPageDto,
	sandboxPageSchema,
	sandboxSchema,
	toSandboxDto,
} from '../dto/sandbox.dto';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SandboxApiKeyBudgetService } from '../services/admission/sandbox-api-key-budget.service';
import { SandboxForkService } from '../services/lifecycle/sandbox-fork.service';
import { canUseManagedSecrets } from '../utils/runtime/managed-secrets-permission.util';
import { attributeToApiKey } from '../utils/sandbox-api-key.util';

@Controller('sandbox')
@ApiTags(OpenApiTag.SANDBOXES)
@ApiBearerAuth()
@ApiErrorResponse()
export class SandboxForkController {
	constructor(
		private readonly forks: SandboxForkService,
		private readonly idempotency: ApiIdempotentRequestService,
		private readonly organizationAccess: OrganizationAccessService,
		private readonly apiKeyBudgets: SandboxApiKeyBudgetService
	) {}

	@Post(':sandboxIdOrName/fork')
	@HttpCode(HttpStatus.OK)
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@SkipThrottle({ authenticated: true })
	@ThrottlerScope('sandbox-create')
	@ApiOperation({
		summary: 'Fork a sandbox',
		operationId: 'forkSandbox',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Fork operation has been initiated',
		schema: sandboxSchema,
	})
	@ApiPaymentRequiredResponse()
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.FORK,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			body: (req: TypedRequest<ForkSandboxDto>) => ({
				name: req.body?.name,
			}),
		},
	})
	async forkSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: forkSandboxSchema }) dto: ForkSandboxDto,
		@Res({ passthrough: true }) response: Response
	): Promise<SandboxDto> {
		const managedSecretsAllowed = await canUseManagedSecrets(
			this.organizationAccess,
			authContext
		);
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate: '/sandbox/:sandboxIdOrName/fork',
				fingerprintInput: { sandboxIdOrName, ...dto },
			},
			async (manager) => {
				await this.apiKeyBudgets.assertRuns(
					manager,
					authContext,
					sandboxIdOrName
				);
				const sandbox = await this.forks.forkSandbox(
					sandboxIdOrName,
					authContext.organizationId,
					dto,
					authContext.principal,
					managedSecretsAllowed
				);
				await attributeToApiKey(manager, sandbox, authContext.credential);
				return {
					body: toSandboxDto(sandbox),
					status: HttpStatus.OK,
					resource: { type: AuditTarget.SANDBOX, id: sandbox.id },
				};
			}
		);
		if (result.replayed) {
			response.setHeader(CustomHeaders.IDEMPOTENCY_REPLAYED.name, 'true');
		}
		return result.body;
	}

	@Get(':sandboxIdOrName/forks')
	@ApiOperation({
		summary: 'Get sandbox fork children',
		operationId: 'getSandboxForks',
	})
	@ApiParam({ name: 'sandboxIdOrName', type: String })
	@ApiContractResponse({ status: HttpStatus.OK, schema: sandboxPageSchema })
	@UseGuards(SandboxAccessGuard)
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	async getSandboxForks(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Query({ schema: listSandboxForksQuerySchema })
		query: ListSandboxForksQueryDto
	): Promise<SandboxPageDto> {
		const page = await this.forks.getForkChildren(
			authContext.organizationId,
			sandboxIdOrName,
			query.includeDestroyed,
			query.limit,
			query.cursor
		);
		return {
			...page,
			items: page.items.map(toSandboxDto),
		};
	}

	@Get(':sandboxIdOrName/ancestors')
	@ApiOperation({
		summary: 'Get sandbox fork ancestor chain',
		operationId: 'getSandboxAncestors',
	})
	@ApiParam({ name: 'sandboxIdOrName', type: String })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sandboxSchema,
		isArray: true,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	async getSandboxAncestors(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string
	): Promise<SandboxDto[]> {
		const ancestors = await this.forks.getForkAncestors(
			authContext.organizationId,
			sandboxIdOrName
		);
		return ancestors.map(toSandboxDto);
	}
}
