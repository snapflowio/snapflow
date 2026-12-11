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
	HttpCode,
	HttpStatus,
	Post,
	Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import { ThrottlerScope } from '../../common/decorators/throttler-scope.decorator';
import { AccessDeniedException } from '../../common/exceptions/access-denied.exception';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	permissionPairs,
	toCredentialPermissions,
} from '../../organization/utils/organization-permissions.util';
import type { Auth } from '../better-auth/better-auth.config';
import { InjectBetterAuth } from '../better-auth/better-auth.provider';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../decorators/allow-auth-methods.decorator';
import { RequireFreshSession } from '../decorators/require-fresh-session.decorator';
import {
	type CreateApiKeyDto,
	type CreatedApiKeyDto,
	createApiKeySchema,
	createdApiKeySchema,
} from '../dto/api-key.dto';
import {
	AdminCredentialService,
	requestsSystemAdminPermission,
} from '../services/admin-credential.service';
import { OrganizationAccessService } from '../services/organization-access.service';
import { API_KEY_CREATOR_FIELD } from '../utils/api-key-metadata.util';

@Controller('api-keys')
@ThrottlerScope(RateLimitThrottler.CREDENTIALS)
@ApiTags(OpenApiTag.API_KEYS)
@AllowAuthMethods([AuthMethod.SESSION])
export class ApiKeyController {
	constructor(
		@InjectBetterAuth() private readonly auth: Auth,
		private readonly organizationAccess: OrganizationAccessService,
		private readonly adminCredentials: AdminCredentialService
	) {}

	@Post()
	@HttpCode(HttpStatus.CREATED)
	@ApiOperation({
		summary:
			'Create an API key for the active organization with explicit permissions',
		operationId: 'createApiKey',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: createdApiKeySchema,
	})
	@RequireFreshSession()
	@RequiredOrganizationPermissions({ apiKey: ['create'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.API_KEY,
		targetIdFromResult: (result: CreatedApiKeyDto) => result.id,
		requestMetadata: {
			body: (request: TypedRequest<CreateApiKeyDto>) => ({
				name: request.body?.name,
				expiresIn: request.body?.expiresIn,
				permissions: request.body?.permissions,
			}),
		},
	})
	async create(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createApiKeySchema }) input: CreateApiKeyDto,
		@Req() request: Request
	): Promise<CreatedApiKeyDto> {
		if (
			requestsSystemAdminPermission(input.permissions) &&
			!(await this.adminCredentials.actsAsAdmin(request, {}))
		) {
			throw new AccessDeniedException();
		}
		const requested = permissionPairs(input.permissions);
		const granted = await this.organizationAccess.grantedToContext(
			authContext,
			requested
		);
		if (granted.length < requested.length) throw new AccessDeniedException();

		const created = await this.auth.api.createApiKey({
			body: {
				organizationId: authContext.organizationId,
				userId: authContext.userId,
				name: input.name,
				expiresIn: input.expiresIn ?? null,
				permissions: input.permissions,
				metadata: { [API_KEY_CREATOR_FIELD]: authContext.userId },
			},
		});
		return {
			id: created.id,
			organizationId: created.referenceId,
			name: created.name,
			key: created.key,
			start: created.start,
			permissions: toCredentialPermissions(created.permissions),
			expiresAt: created.expiresAt
				? new Date(created.expiresAt).toISOString()
				: null,
			createdAt: new Date(created.createdAt).toISOString(),
		};
	}
}
