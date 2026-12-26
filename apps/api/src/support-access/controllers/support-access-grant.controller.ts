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
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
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
import { ACTIVE_ORGANIZATION_ROUTE } from '../../organization/constants/organization-routes.constants';
import {
	SUPPORT_ACCESS_GRANT_ID_PARAM,
	SUPPORT_ACCESS_GRANTS_ROUTE,
} from '../constants/support-access.constants';
import {
	type OpenSupportAccessGrantDto,
	openSupportAccessGrantSchema,
	type SupportAccessGrantDto,
	supportAccessGrantSchema,
} from '../dto/support-access-grant.dto';
import { SupportAccessGrantService } from '../services/support-access-grant.service';

@Controller(`${ACTIVE_ORGANIZATION_ROUTE}/${SUPPORT_ACCESS_GRANTS_ROUTE}`)
@ApiTags(OpenApiTag.ORGANIZATIONS)
@AllowAuthMethods([AuthMethod.SESSION])
@ApiErrorResponse()
export class SupportAccessGrantController {
	constructor(private readonly grants: SupportAccessGrantService) {}

	@Get()
	@ApiOperation({
		summary: 'List support access grants',
		description:
			'Lists the support access of the active organization, newest first: grants owners opened, and emergency access once its notice is due.',
		operationId: 'listSupportAccessGrants',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: supportAccessGrantSchema,
		isArray: true,
	})
	list(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<SupportAccessGrantDto[]> {
		return this.grants.listForOrganization(authContext.organizationId);
	}

	@Post()
	@ApiOperation({
		summary: 'Grant support access',
		description:
			'Lets Snapflow support sign in as members of the active organization for the given hours. Owners only.',
		operationId: 'openSupportAccessGrant',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: supportAccessGrantSchema,
	})
	@RequireFreshSession()
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.SUPPORT_ACCESS_GRANT,
		targetIdFromResult: (result: SupportAccessGrantDto) => result?.id,
		requestMetadata: {
			body: ({ body }: TypedRequest<OpenSupportAccessGrantDto>) => ({
				reason: body?.reason,
				durationHours: body?.durationHours,
			}),
		},
	})
	open(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: openSupportAccessGrantSchema })
		input: OpenSupportAccessGrantDto
	): Promise<SupportAccessGrantDto> {
		return this.grants.open(authContext, input);
	}

	@Post(':grantId/revoke')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Revoke support access',
		description: 'Ends a support access grant early. Owners only.',
		operationId: 'revokeSupportAccessGrant',
	})
	@ApiParam(SUPPORT_ACCESS_GRANT_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: supportAccessGrantSchema,
	})
	@Audit({
		action: AuditAction.REVOKE_SUPPORT_ACCESS,
		targetType: AuditTarget.SUPPORT_ACCESS_GRANT,
		targetIdFromRequest: (request) => request.params.grantId,
	})
	revoke(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('grantId', ParseUUIDPipe) grantId: string
	): Promise<SupportAccessGrantDto> {
		return this.grants.revoke(authContext, grantId);
	}
}
