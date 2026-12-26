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
	HttpStatus,
	NotFoundException,
	Param,
	ParseUUIDPipe,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import { AccessDeniedException } from '../../common/exceptions/access-denied.exception';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	permissionPairs,
	toCredentialPermissions,
} from '../../organization/utils/organization-permissions.util';
import type { Auth } from '../better-auth/better-auth.config';
import { InjectBetterAuth } from '../better-auth/better-auth.provider';
import { API_KEY_CONFIG_ID } from '../constants/api-key.constants';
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
import { AuthErrorCode } from '../enums/auth-error-code.enum';
import { ApiKeyService } from '../services/api-key.service';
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
		private readonly memberAccess: MemberAccessService,
		private readonly apiKeys: ApiKeyService
	) {}

	@Post()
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
				permissions: permissionPairs(request.body?.permissions ?? {}).map(
					({ resource, action }) => `${resource}:${action}`
				),
				projectIds: request.body?.projectIds,
			}),
		},
	})
	async create(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createApiKeySchema }) input: CreateApiKeyDto
	): Promise<CreatedApiKeyDto> {
		const requested = permissionPairs(input.permissions);
		const granted = await this.organizationAccess.grantedToContext(
			authContext,
			requested
		);
		if (granted.length < requested.length) throw new AccessDeniedException();
		const projectIds = input.projectIds
			? await this.memberAccess.reachableProjects(authContext, input.projectIds)
			: null;
		await this.apiKeys.assertCanCreate(authContext.organizationId);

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
		if (projectIds) {
			await this.scopeOrRevoke(
				authContext.organizationId,
				created.id,
				projectIds
			);
		}
		return {
			id: created.id,
			organizationId: created.referenceId,
			name: created.name,
			key: created.key,
			start: created.start,
			permissions: toCredentialPermissions(created.permissions),
			projectIds,
			expiresAt: created.expiresAt
				? new Date(created.expiresAt).toISOString()
				: null,
			createdAt: new Date(created.createdAt).toISOString(),
		};
	}

	@Delete(':apiKeyId')
	@ApiOperation({
		summary: 'Delete an API key of the active organization',
		operationId: 'deleteApiKey',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'The key is deleted and stops working at once.',
	})
	@RequiredOrganizationPermissions({ apiKey: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.API_KEY,
		targetIdFromRequest: (request) => request.params.apiKeyId,
	})
	async delete(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('apiKeyId', ParseUUIDPipe) apiKeyId: string
	): Promise<void> {
		const deleted = await this.apiKeys.delete(
			authContext.organizationId,
			API_KEY_CONFIG_ID.DEFAULT,
			apiKeyId
		);
		if (!deleted) {
			throw new NotFoundException(
				apiError(
					AuthErrorCode.API_KEY_NOT_FOUND,
					'The API key was not found in your organization. Reload the list and try again.'
				)
			);
		}
	}

	private async scopeOrRevoke(
		organizationId: string,
		apiKeyId: string,
		projectIds: string[]
	): Promise<void> {
		try {
			await this.memberAccess.scopeApiKey(apiKeyId, projectIds);
		} catch (error) {
			await this.apiKeys.delete(
				organizationId,
				API_KEY_CONFIG_ID.DEFAULT,
				apiKeyId
			);
			throw error;
		}
	}
}
