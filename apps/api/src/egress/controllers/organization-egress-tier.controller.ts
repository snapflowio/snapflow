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
import { ACTIVE_ORGANIZATION_ROUTE } from '../../organization/constants/organization-routes.constants';
import { EGRESS_TIER_ROUTE } from '../constants/egress-tier.constants';
import {
	type OrganizationEgressTierDto,
	organizationEgressTierSchema,
} from '../dto/organization-egress-tier.dto';
import { EgressTierService } from '../services/egress-tier.service';

@Controller(ACTIVE_ORGANIZATION_ROUTE)
@ApiTags(OpenApiTag.ORGANIZATIONS)
export class OrganizationEgressTierController {
	constructor(private readonly egressTiers: EgressTierService) {}

	@Get(EGRESS_TIER_ROUTE)
	@AllowAuthMethods([AuthMethod.SESSION, AuthMethod.API_KEY])
	@ApiOperation({
		summary:
			"Get the egress tier of the active organization, its limits, this month's outbound traffic and what unlocks the next tier",
		operationId: 'getOrganizationEgressTier',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationEgressTierSchema,
	})
	getEgressTier(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<OrganizationEgressTierDto> {
		return this.egressTiers.overview(authContext.organizationId);
	}
}
