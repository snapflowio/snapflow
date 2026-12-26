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
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Res,
	UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ForbidImpersonation } from '../../auth/decorators/forbid-impersonation.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { markIdempotentReplay } from '../../idempotency/utils/idempotency-replay.util';
import {
	type CreateProtectedAccessGrantDto,
	createProtectedAccessGrantSchema,
	type ProtectedAccessGrantDto,
	protectedAccessGrantSchema,
} from '../../networking/dto/protected-access.dto';
import { ProtectedAccessGrantService } from '../../networking/services/protected-access/protected-access-grant.service';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SandboxService } from '../services/core/sandbox.service';

@Controller('sandbox/:sandboxId/exposures')
@ApiTags(OpenApiTag.EXPOSURES)
@UseGuards(SandboxAccessGuard)
export class ExposureAccessGrantController {
	constructor(
		private readonly sandboxes: SandboxService,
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
		const workloadId = await this.sandboxes.resolveWorkloadId(
			sandboxId,
			authContext.organizationId
		);
		const active = await this.protectedAccessGrants.awaitActive(
			authContext,
			workloadId,
			exposureId
		);
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate:
					'/sandbox/:sandboxId/exposures/:exposureId/access-grants',
				fingerprintInput: { workloadId, exposureId, ...input },
			},
			async () => ({
				body: await this.protectedAccessGrants.issue(
					authContext,
					active,
					input
				),
				status: HttpStatus.CREATED,
				sensitive: true,
				resource: { type: 'protected_access_grant', id: exposureId },
			})
		);
		markIdempotentReplay(response, result.replayed);
		return result.body;
	}

	@Delete(':exposureId/access-grants/:token')
	@ApiOperation({
		summary:
			'Revoke a protected exposure grant and end the session opened with it',
		operationId: 'revokeProtectedAccessGrant',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	async revokeAccessGrant(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string,
		@Param('exposureId', ParseUUIDPipe) exposureId: string,
		@Param('token') token: string
	): Promise<void> {
		return this.protectedAccessGrants.revoke(
			authContext.organizationId,
			await this.sandboxes.resolveWorkloadId(
				sandboxId,
				authContext.organizationId
			),
			exposureId,
			token
		);
	}
}
