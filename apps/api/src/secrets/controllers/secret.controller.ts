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
	Delete,
	Get,
	Headers,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Patch,
	Post,
	Query,
	Res,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import type { Response } from 'express';
import {
	Audit,
	MASKED_AUDIT_VALUE,
	TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { markIdempotentReplay } from '../../idempotency/utils/idempotency-replay.util';
import { parseRequiredResourceVersion } from '../../infra/database/utils/resource-version.util';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type CreateSecretDto,
	createSecretSchema,
	type SecretDto,
	type SecretPageDto,
	secretPageSchema,
	secretSchema,
	toSecretDto,
	type UpdateSecretDto,
	updateSecretSchema,
} from '../dto/secret.dto';
import { SecretResourceService } from '../services/secret-resource.service';

@Controller('secrets')
@ThrottlerScope(RateLimitThrottler.CREDENTIALS)
@ApiTags(OpenApiTag.SECRETS)
export class SecretController {
	constructor(
		private readonly secrets: SecretResourceService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Get()
	@ApiOperation({ operationId: 'listSecrets', summary: 'List secret metadata' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: secretPageSchema,
	})
	@RequiredOrganizationPermissions({ secrets: ['read'] })
	list(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<SecretPageDto> {
		return this.secrets.list(context.organizationId, query.limit, query.cursor);
	}

	@Get(':secretId')
	@ApiOperation({ operationId: 'getSecret', summary: 'Get secret metadata' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: secretSchema,
	})
	@RequiredOrganizationPermissions({ secrets: ['read'] })
	async get(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('secretId', ParseUUIDPipe) secretId: string
	): Promise<SecretDto> {
		return toSecretDto(
			await this.secrets.findOne(context.organizationId, secretId)
		);
	}

	@Post()
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		operationId: 'createSecret',
		summary: 'Create a secret and its first immutable version',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: secretSchema,
	})
	@RequiredOrganizationPermissions({ secrets: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.SECRET,
		targetIdFromResult: (result: SecretDto) => result.id,
		requestMetadata: {
			body: (request: TypedRequest<CreateSecretDto>) => ({
				name: request.body.name,
				value: MASKED_AUDIT_VALUE,
			}),
		},
	})
	async create(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createSecretSchema }) input: CreateSecretDto,
		@Res({ passthrough: true }) response: Response
	): Promise<SecretDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: context.organizationId,
				principal: context.principal,
				method: 'POST',
				routeTemplate: '/secrets',
				fingerprintInput: input,
			},
			async (manager) => {
				const secret = await this.secrets.create(
					context.organizationId,
					context.principal,
					input,
					manager
				);
				return {
					body: toSecretDto(secret),
					status: HttpStatus.CREATED,
					resource: { type: AuditTarget.SECRET, id: secret.id },
				};
			}
		);
		markIdempotentReplay(response, result.replayed);
		return result.body;
	}

	@Patch(':secretId')
	@ApiOperation({
		operationId: 'updateSecret',
		summary: 'Update secret metadata',
	})
	@ApiHeader(CustomHeaders.IF_MATCH)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: secretSchema,
	})
	@RequiredOrganizationPermissions({ secrets: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.SECRET,
		targetIdFromRequest: (request) => request.params.secretId,
		requestMetadata: {
			body: (request: TypedRequest<UpdateSecretDto>) => ({
				name: request.body.name,
				description: request.body.description,
			}),
		},
	})
	async update(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('secretId', ParseUUIDPipe) secretId: string,
		@Headers(CustomHeaders.IF_MATCH.name) ifMatch: string | undefined,
		@Body({ schema: updateSecretSchema }) input: UpdateSecretDto
	): Promise<SecretDto> {
		const secret = await this.secrets.update(
			context.organizationId,
			secretId,
			parseRequiredResourceVersion(ifMatch),
			input
		);
		return toSecretDto(secret);
	}

	@Delete(':secretId')
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Secret deleted',
	})
	@ApiOperation({
		operationId: 'deleteSecret',
		summary: 'Delete an unreferenced secret',
	})
	@ApiHeader(CustomHeaders.IF_MATCH)
	@RequiredOrganizationPermissions({ secrets: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.SECRET,
		targetIdFromRequest: (request) => request.params.secretId,
	})
	delete(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('secretId', ParseUUIDPipe) secretId: string,
		@Headers(CustomHeaders.IF_MATCH.name) ifMatch: string | undefined
	): Promise<void> {
		return this.secrets.delete(
			context.organizationId,
			secretId,
			parseRequiredResourceVersion(ifMatch)
		);
	}
}
