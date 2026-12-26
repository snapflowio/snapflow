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
	Patch,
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
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type OrganizationMemberDto,
	type OrganizationMemberListDto,
	organizationMemberListSchema,
	organizationMemberSchema,
	type UpdateOrganizationMemberRolesDto,
	updateOrganizationMemberRolesSchema,
} from '../../organization/dto/organization-member.dto';
import { RequireFreshSession } from '../decorators/require-fresh-session.decorator';
import { OrganizationMemberDirectoryService } from '../services/organization-member-directory.service';

@Controller('members')
@ApiTags(OpenApiTag.ORGANIZATIONS)
@ApiErrorResponse()
export class OrganizationMemberController {
	constructor(private readonly members: OrganizationMemberDirectoryService) {}

	@Get()
	@ApiOperation({
		summary: 'List the members of the active organization',
		description: 'Members in the order they joined.',
		operationId: 'listOrganizationMembers',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationMemberListSchema,
	})
	@RequiredOrganizationPermissions({ member: ['read'] })
	list(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<OrganizationMemberListDto> {
		return this.members.list(authContext.organizationId);
	}

	@Get(':memberId')
	@ApiOperation({
		summary: 'Get a member of the active organization',
		operationId: 'getOrganizationMember',
	})
	@ApiParam({ name: 'memberId', format: 'uuid' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationMemberSchema,
	})
	@RequiredOrganizationPermissions({ member: ['read'] })
	get(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('memberId', ParseUUIDPipe) memberId: string
	): Promise<OrganizationMemberDto> {
		return this.members.find(authContext.organizationId, memberId);
	}

	@Patch(':memberId/roles')
	@ApiOperation({
		summary: 'Replace the roles of a member',
		description:
			'You can only change members, and give roles, whose permissions your credential holds. The owner role stays in the dashboard.',
		operationId: 'updateOrganizationMemberRoles',
	})
	@ApiParam({ name: 'memberId', format: 'uuid' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationMemberSchema,
	})
	@RequireFreshSession({ allowApiKeys: true })
	@RequiredOrganizationPermissions({ member: ['update'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.MEMBER,
		targetIdFromRequest: (request) => request.params.memberId,
		requestMetadata: {
			body: (request: TypedRequest<UpdateOrganizationMemberRolesDto>) => ({
				roles: request.body?.roles,
			}),
		},
	})
	updateRoles(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('memberId', ParseUUIDPipe) memberId: string,
		@Body({ schema: updateOrganizationMemberRolesSchema })
		input: UpdateOrganizationMemberRolesDto
	): Promise<OrganizationMemberDto> {
		return this.members.updateRoles(authContext, memberId, input);
	}

	@Delete(':memberId')
	@ApiOperation({
		summary: 'Remove a member from the active organization',
		description:
			'You can only remove members whose permissions your credential holds. Owners are removed in the dashboard.',
		operationId: 'removeOrganizationMember',
	})
	@ApiParam({ name: 'memberId', format: 'uuid' })
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@RequireFreshSession({ allowApiKeys: true })
	@RequiredOrganizationPermissions({ member: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.MEMBER,
		targetIdFromRequest: (request) => request.params.memberId,
	})
	remove(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('memberId', ParseUUIDPipe) memberId: string
	): Promise<void> {
		return this.members.remove(authContext, memberId);
	}
}
