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
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Res,
	UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Response } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { markIdempotentReplay } from '../../idempotency/utils/idempotency-replay.util';
import { parseRequiredResourceVersion } from '../../infra/database/utils/resource-version.util';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type ReplaceSandboxSecretBindingsDto,
	replaceSandboxSecretBindingsSchema,
	type SandboxSecretBindingSetDto,
	sandboxSecretBindingSetSchema,
} from '../dto/secret.dto';
import { SandboxBindingAccessGuard } from '../guards/sandbox-binding-access.guard';
import { SecretService } from '../services/secret.service';

@Controller('secrets')
@ThrottlerScope(RateLimitThrottler.CREDENTIALS)
@ApiTags(OpenApiTag.SECRETS)
export class SecretBindingController {
	constructor(
		private readonly sandboxBindings: SecretService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Get('sandbox/:sandboxId/bindings')
	@ApiOperation({
		operationId: 'getSandboxSecretBindings',
		summary: 'Get pinned sandbox secret binding metadata',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sandboxSecretBindingSetSchema,
	})
	@UseGuards(SandboxBindingAccessGuard)
	@RequiredOrganizationPermissions({ secrets: ['read'] })
	getSandboxBindings(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('sandboxId', ParseUUIDPipe) sandboxId: string
	): Promise<SandboxSecretBindingSetDto> {
		return this.sandboxBindings.getSandboxBindings(
			context.organizationId,
			sandboxId
		);
	}

	@Post('sandbox/:sandboxId/bindings')
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiHeader(CustomHeaders.IF_MATCH)
	@ApiOperation({
		operationId: 'replaceSandboxSecretBindings',
		summary: 'Replace pinned bindings for a stopped sandbox',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sandboxSecretBindingSetSchema,
	})
	@UseGuards(SandboxBindingAccessGuard)
	@RequiredOrganizationPermissions({ secrets: ['use'], sandboxes: ['write'] })
	@Audit({
		action: AuditAction.REPLACE_SECRET_BINDINGS,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (request) => request.params.sandboxId,
		requestMetadata: {
			bindings: (request: TypedRequest<ReplaceSandboxSecretBindingsDto>) =>
				request.body.bindings.map(
					({ name, secretId }) => `${name}:${secretId}`
				),
		},
	})
	async replaceSandboxBindings(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('sandboxId', ParseUUIDPipe) sandboxId: string,
		@Headers(CustomHeaders.IF_MATCH.name) ifMatch: string | undefined,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: replaceSandboxSecretBindingsSchema })
		input: ReplaceSandboxSecretBindingsDto,
		@Res({ passthrough: true }) response: Response
	): Promise<SandboxSecretBindingSetDto> {
		const expectedVersion = parseRequiredResourceVersion(ifMatch);
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: context.organizationId,
				principal: context.principal,
				method: 'POST',
				routeTemplate: '/secrets/sandbox/:sandboxId/bindings',
				fingerprintInput: { sandboxId, expectedVersion, ...input },
			},
			async (manager) => ({
				body: await this.sandboxBindings.replaceSandboxBindings(
					manager,
					context.organizationId,
					sandboxId,
					expectedVersion,
					input,
					context.principal
				),
				status: HttpStatus.OK,
			})
		);
		markIdempotentReplay(response, result.replayed);
		return result.body;
	}
}
