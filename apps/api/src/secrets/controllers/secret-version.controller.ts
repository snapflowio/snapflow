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
	ParseIntPipe,
	ParseUUIDPipe,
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
import { Audit } from '../../audit/decorators/audit.decorator';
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
	type CreateSecretVersionDto,
	createSecretVersionSchema,
	type SecretVersionDto,
	type SecretVersionPageDto,
	secretVersionPageSchema,
	secretVersionSchema,
	toSecretVersionDto,
} from '../dto/secret.dto';
import { SecretResourceService } from '../services/secret-resource.service';

@Controller('secrets')
@ThrottlerScope(RateLimitThrottler.CREDENTIALS)
@ApiTags(OpenApiTag.SECRETS)
export class SecretVersionController {
	constructor(
		private readonly secrets: SecretResourceService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Get(':secretId/versions')
	@ApiOperation({
		operationId: 'listSecretVersions',
		summary: 'List immutable secret versions',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: secretVersionPageSchema,
	})
	@RequiredOrganizationPermissions({ secrets: ['read'] })
	listVersions(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('secretId', ParseUUIDPipe) secretId: string,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<SecretVersionPageDto> {
		return this.secrets.listVersions(
			context.organizationId,
			secretId,
			query.limit,
			query.cursor
		);
	}

	@Post(':secretId/versions')
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		operationId: 'createSecretVersion',
		summary: 'Create a new immutable secret version',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: secretVersionSchema,
	})
	@RequiredOrganizationPermissions({ secrets: ['write'] })
	@Audit({
		action: AuditAction.ROTATE_SECRET,
		targetType: AuditTarget.SECRET,
		targetIdFromRequest: (request) => request.params.secretId,
	})
	async createVersion(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('secretId', ParseUUIDPipe) secretId: string,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createSecretVersionSchema })
		input: CreateSecretVersionDto,
		@Res({ passthrough: true }) response: Response
	): Promise<SecretVersionDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: context.organizationId,
				principal: context.principal,
				method: 'POST',
				routeTemplate: '/secrets/:secretId/versions',
				fingerprintInput: { secretId, ...input },
			},
			async (manager) => ({
				body: toSecretVersionDto(
					await this.secrets.createVersion(
						context.organizationId,
						secretId,
						context.principal,
						input,
						manager
					)
				),
				status: HttpStatus.CREATED,
			})
		);
		markIdempotentReplay(response, result.replayed);
		return result.body;
	}

	@Post(':secretId/versions/:version/revoke')
	@ApiOperation({
		operationId: 'revokeSecretVersion',
		summary: 'Revoke a non-current secret version',
	})
	@ApiHeader(CustomHeaders.IF_MATCH)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: secretVersionSchema,
	})
	@RequiredOrganizationPermissions({ secrets: ['write'] })
	@Audit({
		action: AuditAction.REVOKE_SECRET_VERSION,
		targetType: AuditTarget.SECRET,
		targetIdFromRequest: (request) => request.params.secretId,
		requestMetadata: { version: (request) => request.params.version },
	})
	async revokeVersion(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('secretId', ParseUUIDPipe) secretId: string,
		@Param('version', ParseIntPipe) version: number,
		@Headers(CustomHeaders.IF_MATCH.name) ifMatch: string | undefined
	): Promise<SecretVersionDto> {
		const revoked = await this.secrets.revokeVersion(
			context.organizationId,
			secretId,
			version,
			parseRequiredResourceVersion(ifMatch)
		);
		return toSecretVersionDto(revoked);
	}
}
