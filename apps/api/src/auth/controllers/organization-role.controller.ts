/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type OrganizationRoleListDto,
	organizationRoleListSchema,
} from '../../organization/dto/organization-role.dto';
import { OrganizationRoleDirectoryService } from '../services/organization-role-directory.service';

@Controller('roles')
@ApiTags(OpenApiTag.ORGANIZATIONS)
@ApiErrorResponse()
export class OrganizationRoleController {
	constructor(private readonly roles: OrganizationRoleDirectoryService) {}

	@Get()
	@ApiOperation({
		summary: 'List the roles members of the active organization can hold',
		description:
			'Built-in base and preset roles first, then the custom roles of the organization by name.',
		operationId: 'listOrganizationRoles',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationRoleListSchema,
	})
	@RequiredOrganizationPermissions({ ac: ['read'] })
	list(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<OrganizationRoleListDto> {
		return this.roles.list(authContext.organizationId);
	}
}
