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
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ORGANIZATION_ID_PARAM } from '../../admin/constants/admin-organization.constants';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	SUPPORT_ACCESS_GRANT_ID_PARAM,
	SUPPORT_ACCESS_GRANTS_ROUTE,
} from '../constants/support-access.constants';
import {
	type RequestEmergencySupportAccessDto,
	requestEmergencySupportAccessSchema,
	type SupportAccessGrantDto,
	supportAccessGrantSchema,
} from '../dto/support-access-grant.dto';
import { SupportAccessGrantService } from '../services/support-access-grant.service';

@Controller('admin')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
@ApiErrorResponse()
export class AdminSupportAccessGrantController {
	constructor(private readonly grants: SupportAccessGrantService) {}

	@Get(`organizations/:organizationId/${SUPPORT_ACCESS_GRANTS_ROUTE}`)
	@ApiOperation({
		summary: 'List the support access of an organization',
		operationId: 'adminListSupportAccessGrants',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: supportAccessGrantSchema,
		isArray: true,
	})
	list(
		@Param('organizationId', ParseUUIDPipe) organizationId: string
	): Promise<SupportAccessGrantDto[]> {
		return this.grants.listForAdmin(organizationId);
	}

	@Post(`organizations/:organizationId/${SUPPORT_ACCESS_GRANTS_ROUTE}`)
	@ApiOperation({
		summary: 'Request emergency support access',
		description:
			'Asks for access without the customer, for abuse, legal or security incidents. A second admin must approve it. The owners get a notice when the access ends, unless a legal order forbids it.',
		operationId: 'adminRequestEmergencySupportAccess',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: supportAccessGrantSchema,
	})
	@RequireFreshSession()
	requestEmergency(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('organizationId', ParseUUIDPipe) organizationId: string,
		@Body({ schema: requestEmergencySupportAccessSchema })
		input: RequestEmergencySupportAccessDto
	): Promise<SupportAccessGrantDto> {
		return this.grants.requestEmergency(authContext, organizationId, input);
	}

	@Post(`${SUPPORT_ACCESS_GRANTS_ROUTE}/:grantId/approval`)
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Approve emergency support access',
		description: 'Only an admin other than the requester can approve.',
		operationId: 'adminApproveEmergencySupportAccess',
	})
	@ApiParam(SUPPORT_ACCESS_GRANT_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: supportAccessGrantSchema,
	})
	@RequireFreshSession()
	approve(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('grantId', ParseUUIDPipe) grantId: string
	): Promise<SupportAccessGrantDto> {
		return this.grants.approveEmergency(authContext, grantId);
	}

	@Post(`${SUPPORT_ACCESS_GRANTS_ROUTE}/:grantId/revoke`)
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Revoke emergency support access',
		description: 'Ends emergency access, or rejects a pending request.',
		operationId: 'adminRevokeEmergencySupportAccess',
	})
	@ApiParam(SUPPORT_ACCESS_GRANT_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: supportAccessGrantSchema,
	})
	revoke(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('grantId', ParseUUIDPipe) grantId: string
	): Promise<SupportAccessGrantDto> {
		return this.grants.revokeEmergency(authContext, grantId);
	}
}
