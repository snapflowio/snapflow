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
	ParseUUIDPipe,
	Put,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import {
	ORGANIZATION_ID_PARAM,
	ORGANIZATION_TARGET,
} from '../../admin/constants/admin-organization.constants';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import { EGRESS_TIER_ROUTE } from '../constants/egress-tier.constants';
import {
	type OrganizationEgressTierDto,
	organizationEgressTierSchema,
} from '../dto/organization-egress-tier.dto';
import {
	type UpdateEgressTierOverrideDto,
	updateEgressTierOverrideSchema,
} from '../dto/update-egress-tier-override.dto';
import { EgressTierService } from '../services/egress-tier.service';

@Controller('admin/organizations')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminEgressTierController {
	constructor(private readonly egressTiers: EgressTierService) {}

	@Get(`:organizationId/${EGRESS_TIER_ROUTE}`)
	@ApiOperation({
		summary: 'Get the egress tier of an organization',
		operationId: 'adminGetOrganizationEgressTier',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationEgressTierSchema,
	})
	getEgressTier(
		@Param('organizationId', ParseUUIDPipe) organizationId: string
	): Promise<OrganizationEgressTierDto> {
		return this.egressTiers.overview(organizationId);
	}

	@Put(`:organizationId/${EGRESS_TIER_ROUTE}`)
	@ApiOperation({
		summary:
			'Set or clear the egress tier that replaces the automatic tier of an organization',
		operationId: 'adminUpdateOrganizationEgressTier',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationEgressTierSchema,
	})
	@Audit({
		action: AuditAction.UPDATE_EGRESS_TIER,
		...ORGANIZATION_TARGET,
		requestMetadata: {
			body: (request: TypedRequest<UpdateEgressTierOverrideDto>) => ({
				...request.body,
			}),
		},
	})
	updateEgressTier(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('organizationId', ParseUUIDPipe) organizationId: string,
		@Body({ schema: updateEgressTierOverrideSchema })
		input: UpdateEgressTierOverrideDto
	): Promise<OrganizationEgressTierDto> {
		return this.egressTiers.setOverride(
			organizationId,
			input.tier,
			context.userId
		);
	}
}
