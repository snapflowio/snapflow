/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, Delete, Get, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import { type OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ACTIVE_ORGANIZATION_ROUTE } from '../../organization/constants/organization-routes.constants';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { activeOrganizationId } from '../../organization/utils/active-organization.util';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../decorators/allow-auth-methods.decorator';
import { RequireFreshSession } from '../decorators/require-fresh-session.decorator';
import {
	type OrganizationDeletionBlockersDto,
	organizationDeletionBlockersSchema,
} from '../dto/deletion-blockers.dto';
import { OrganizationDeletionService } from '../services/organization-deletion.service';

@Controller(ACTIVE_ORGANIZATION_ROUTE)
@ApiTags(OpenApiTag.ORGANIZATIONS)
@AllowAuthMethods([AuthMethod.SESSION])
export class OrganizationDeletionController {
	constructor(private readonly deletion: OrganizationDeletionService) {}

	@Get('deletion-blockers')
	@ApiOperation({
		summary: 'List what blocks deleting the active organization',
		operationId: 'getActiveOrganizationDeletionBlockers',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description:
			'Resources to delete and funds to withdraw before the organization can be deleted',
		schema: organizationDeletionBlockersSchema,
	})
	@RequiredOrganizationPermissions({ organization: ['delete'] })
	getDeletionBlockers(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<OrganizationDeletionBlockersDto> {
		return this.deletion.blockers(authContext.organizationId);
	}

	@Delete()
	@ApiOperation({
		summary: 'Delete the active organization',
		operationId: 'deleteActiveOrganization',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description:
			'The organization is deleted and every member loses access to it.',
	})
	@RequireFreshSession()
	@RequiredOrganizationPermissions({ organization: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.ORGANIZATION,
		targetIdFromRequest: activeOrganizationId,
	})
	async deleteActiveOrganization(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<void> {
		await this.deletion.delete(authContext.organizationId);
	}
}
