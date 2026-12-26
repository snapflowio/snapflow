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
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type CreateOrganizationInvitationDto,
	createOrganizationInvitationSchema,
	type OrganizationInvitationDto,
	type OrganizationInvitationListDto,
	organizationInvitationListSchema,
	organizationInvitationSchema,
} from '../../organization/dto/organization-invitation.dto';
import { RequireFreshSession } from '../decorators/require-fresh-session.decorator';
import { OrganizationInvitationDirectoryService } from '../services/organization-invitation-directory.service';

@Controller('invitations')
@ApiTags(OpenApiTag.ORGANIZATIONS)
@ApiErrorResponse()
export class OrganizationInvitationController {
	constructor(
		private readonly invitations: OrganizationInvitationDirectoryService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List the pending invitations of the active organization',
		operationId: 'listOrganizationInvitations',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationInvitationListSchema,
	})
	@RequiredOrganizationPermissions({ invitation: ['read'] })
	list(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<OrganizationInvitationListDto> {
		return this.invitations.list(authContext.organizationId);
	}

	@Post()
	@ApiOperation({
		summary: 'Invite someone to the active organization by email',
		description:
			'Sends the invitation email. A pending invitation for the same address is replaced. You can only give roles whose permissions your credential holds; the owner role stays in the dashboard.',
		operationId: 'createOrganizationInvitation',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: organizationInvitationSchema,
	})
	@RequireFreshSession({ allowApiKeys: true })
	@ThrottlerScope(RateLimitThrottler.INVITATION_EMAILS)
	@RequiredOrganizationPermissions({ invitation: ['create'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.INVITATION,
		targetIdFromResult: (result: OrganizationInvitationDto) => result.id,
		requestMetadata: {
			body: (request: TypedRequest<CreateOrganizationInvitationDto>) => ({
				email: request.body?.email,
				roles: request.body?.roles,
			}),
		},
	})
	create(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createOrganizationInvitationSchema })
		input: CreateOrganizationInvitationDto
	): Promise<OrganizationInvitationDto> {
		return this.invitations.create(authContext, input);
	}

	@Post(':invitationId/resend')
	@ApiOperation({
		summary: 'Send a pending invitation again and extend its expiry',
		operationId: 'resendOrganizationInvitation',
	})
	@ApiParam({ name: 'invitationId', format: 'uuid' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationInvitationSchema,
	})
	@RequireFreshSession({ allowApiKeys: true })
	@ThrottlerScope(RateLimitThrottler.INVITATION_EMAILS)
	@RequiredOrganizationPermissions({ invitation: ['create'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.INVITATION,
		targetIdFromRequest: (request) => request.params.invitationId,
	})
	resend(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('invitationId', ParseUUIDPipe) invitationId: string
	): Promise<OrganizationInvitationDto> {
		return this.invitations.resend(authContext, invitationId);
	}

	@Delete(':invitationId')
	@ApiOperation({
		summary: 'Cancel a pending invitation',
		operationId: 'cancelOrganizationInvitation',
	})
	@ApiParam({ name: 'invitationId', format: 'uuid' })
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@RequiredOrganizationPermissions({ invitation: ['cancel'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.INVITATION,
		targetIdFromRequest: (request) => request.params.invitationId,
	})
	cancel(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('invitationId', ParseUUIDPipe) invitationId: string
	): Promise<void> {
		return this.invitations.cancel(authContext.organizationId, invitationId);
	}
}
