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
import { ACTIVE_ORGANIZATION_ROUTE } from '../../organization/constants/organization-routes.constants';
import {
	type EffectivePermissionsDto,
	effectivePermissionsSchema,
} from '../../organization/dto/effective-permissions.dto';
import { SanctionedPersonAccess } from '../decorators/sanctioned-person-access.decorator';
import { OrganizationAccessService } from '../services/organization-access.service';

@Controller(ACTIVE_ORGANIZATION_ROUTE)
@ApiTags(OpenApiTag.ORGANIZATIONS)
@ApiErrorResponse()
export class EffectivePermissionsController {
	constructor(private readonly organizationAccess: OrganizationAccessService) {}

	@Get('permissions')
	@SanctionedPersonAccess()
	@ApiOperation({
		summary: 'Get what the caller can do in the active organization',
		description:
			'Returns the roles of the member and every action the credential of this request can take, with all roles, the limits of an API key and the limits of a support session already applied.',
		operationId: 'getEffectivePermissions',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: effectivePermissionsSchema,
	})
	get(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<EffectivePermissionsDto> {
		return this.organizationAccess.effectivePermissions(authContext);
	}
}
