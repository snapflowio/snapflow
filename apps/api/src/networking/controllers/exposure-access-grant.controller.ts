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
	Headers,
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Res,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ForbidImpersonation } from '../../auth/decorators/forbid-impersonation.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type CreateProtectedAccessGrantDto,
	createProtectedAccessGrantSchema,
	type ProtectedAccessGrantDto,
	protectedAccessGrantSchema,
} from '../dto/protected-access.dto';
import { ProtectedAccessGrantService } from '../services/protected-access/protected-access-grant.service';

@Controller('sandbox/:sandboxId/exposures')
@ApiTags(OpenApiTag.EXPOSURES)
export class ExposureAccessGrantController {
	constructor(
		private readonly protectedAccessGrants: ProtectedAccessGrantService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Post(':exposureId/access-grants')
	@ForbidImpersonation()
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary: 'Issue a short-lived single-use protected exposure grant',
		operationId: 'createProtectedAccessGrant',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: protectedAccessGrantSchema,
	})
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	async createAccessGrant(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Param('exposureId', ParseUUIDPipe) exposureId: string,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createProtectedAccessGrantSchema })
		input: CreateProtectedAccessGrantDto,
		@Res({ passthrough: true }) response: Response
	): Promise<ProtectedAccessGrantDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate:
					'/sandbox/:sandboxId/exposures/:exposureId/access-grants',
				fingerprintInput: { sandboxId, exposureId, ...input },
			},
			async () => ({
				body: await this.protectedAccessGrants.issueWhenActive(
					authContext,
					sandboxId,
					exposureId,
					input
				),
				status: HttpStatus.CREATED,
				sensitive: true,
				resource: { type: 'protected_access_grant', id: exposureId },
			})
		);
		if (result.replayed) {
			response.setHeader(CustomHeaders.IDEMPOTENCY_REPLAYED.name, 'true');
		}
		return result.body;
	}

	@Delete(':exposureId/access-grants/:token')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary: 'Revoke an unredeemed protected exposure grant',
		operationId: 'revokeProtectedAccessGrant',
	})
	@ApiResponse({ status: HttpStatus.NO_CONTENT })
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	revokeAccessGrant(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Param('exposureId', ParseUUIDPipe) exposureId: string,
		@Param('token') token: string
	): Promise<void> {
		return this.protectedAccessGrants.revoke(
			authContext.organizationId,
			sandboxId,
			exposureId,
			token
		);
	}
}
