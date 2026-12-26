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
	HttpStatus,
	Param,
	Put,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type MemberAccessDto,
	memberAccessSchema,
	type ReplaceMemberAccessDto,
	replaceMemberAccessSchema,
} from '../../organization/dto/member-access.dto';
import { MemberGuard } from '../../organization/guards/member.guard';
import { MemberAccessEditorService } from '../services/member-access-editor.service';

@Controller('members')
@ApiTags(OpenApiTag.ORGANIZATIONS)
@ApiErrorResponse()
export class MemberAccessController {
	constructor(private readonly memberAccess: MemberAccessEditorService) {}

	@Get(':memberId/access')
	@ApiOperation({
		summary: 'Get the project access of a member',
		description:
			'Returns the projects, environments and services a member can reach. Owners and admins reach every project.',
		operationId: 'getMemberAccess',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: memberAccessSchema })
	@UseGuards(MemberGuard)
	@RequiredOrganizationPermissions({ member: ['update'] })
	getMemberAccess(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('memberId') memberId: string
	): Promise<MemberAccessDto> {
		return this.memberAccess.find(authContext.organizationId, memberId);
	}

	@Put(':memberId/access')
	@ApiOperation({
		summary: 'Replace the project access of a member',
		description:
			'Replaces the projects, environments and services a member can reach. Listing a service also grants its environment.',
		operationId: 'replaceMemberAccess',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: memberAccessSchema })
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(MemberGuard)
	@RequiredOrganizationPermissions({ member: ['update'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.MEMBER,
		targetIdFromRequest: (request) => request.params.memberId,
		requestMetadata: {
			body: (request: TypedRequest<ReplaceMemberAccessDto>) => ({
				projects: request.body?.projects,
			}),
		},
	})
	replaceMemberAccess(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('memberId') memberId: string,
		@Body({ schema: replaceMemberAccessSchema }) input: ReplaceMemberAccessDto
	): Promise<MemberAccessDto> {
		return this.memberAccess.replace(authContext, memberId, input);
	}
}
