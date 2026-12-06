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
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ACTIVE_ORGANIZATION_ROUTE } from '../constants/organization-routes.constants';
import {
	type OrganizationLimitsDto,
	organizationLimitsSchema,
	toOrganizationLimitsDto,
} from '../dto/organization-limits.dto';
import {
	type OrganizationUsageOverviewDto,
	organizationUsageOverviewSchema,
} from '../dto/organization-usage-overview.dto';
import { OrganizationLimitsService } from '../services/organization-limits.service';
import { OrganizationUsageOverviewService } from '../services/usage/organization-usage-overview.service';

@Controller(ACTIVE_ORGANIZATION_ROUTE)
@ApiTags(OpenApiTag.ORGANIZATIONS)
@AllowAuthMethods([AuthMethod.SESSION, AuthMethod.API_KEY])
export class OrganizationUsageController {
	constructor(
		private readonly limits: OrganizationLimitsService,
		private readonly usageOverview: OrganizationUsageOverviewService
	) {}

	@Get('limits')
	@ApiOperation({
		summary: 'Get the limits of the active organization',
		operationId: 'getOrganizationLimits',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationLimitsSchema,
	})
	async getLimits(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<OrganizationLimitsDto> {
		return toOrganizationLimitsDto(
			await this.limits.get(authContext.organizationId)
		);
	}

	@Get('usage')
	@ApiOperation({
		summary: 'Get the current usage overview of the active organization',
		operationId: 'getOrganizationUsageOverview',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationUsageOverviewSchema,
	})
	getUsageOverview(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<OrganizationUsageOverviewDto> {
		return this.usageOverview.getUsageOverview(authContext.organizationId);
	}
}
