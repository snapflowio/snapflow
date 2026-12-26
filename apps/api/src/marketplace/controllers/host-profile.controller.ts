/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, Get, HttpStatus, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { activeOrganizationId } from '../../organization/utils/active-organization.util';
import { MARKETPLACE_ROUTE } from '../constants/marketplace.constants';
import {
	type HostProfileDto,
	hostProfileSchema,
	type UpdateHostProfileDto,
	updateHostProfileSchema,
} from '../dto/host-profile.dto';
import {
	type HostVerificationDto,
	hostVerificationSchema,
	type RequestHostVerificationDto,
	requestHostVerificationSchema,
} from '../dto/host-verification.dto';
import { HostProfileService } from '../services/host-profile.service';

@Controller(MARKETPLACE_ROUTE.HOST_PROFILE)
@ApiTags(OpenApiTag.HOST_PROFILE)
export class HostProfileController {
	constructor(private readonly profiles: HostProfileService) {}

	@Get()
	@ApiOperation({
		summary:
			"Get the organization's host profile and the stats its listings show",
		operationId: 'getHostProfile',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: hostProfileSchema })
	@RequiredOrganizationPermissions({ listings: ['read'] })
	get(
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<HostProfileDto> {
		return this.profiles.get(context.organizationId);
	}

	@Put()
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Set the name and description listings show for the host',
		operationId: 'updateHostProfile',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: hostProfileSchema })
	@RequiredOrganizationPermissions({ listings: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.ORGANIZATION,
		targetIdFromRequest: activeOrganizationId,
		requestMetadata: {
			body: (request: TypedRequest<UpdateHostProfileDto>) => ({
				displayName: request.body?.displayName,
				description: request.body?.description,
			}),
		},
	})
	update(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Body({ schema: updateHostProfileSchema }) input: UpdateHostProfileDto
	): Promise<HostProfileDto> {
		return this.profiles.update(context.organizationId, input);
	}

	@Get('verification')
	@ApiOperation({
		summary: "Get the state of the organization's host verification",
		operationId: 'getHostVerification',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostVerificationSchema,
	})
	@RequiredOrganizationPermissions({ listings: ['read'] })
	verification(
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<HostVerificationDto> {
		return this.profiles.verification(context.organizationId);
	}

	@Post('verification')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary:
			'Ask staff to verify the host so its machines can show the Verified badge',
		operationId: 'requestHostVerification',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostVerificationSchema,
	})
	@RequiredOrganizationPermissions({ listings: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.ORGANIZATION,
		targetIdFromRequest: activeOrganizationId,
		requestMetadata: {
			body: (request: TypedRequest<RequestHostVerificationDto>) => ({
				kind: request.body?.kind,
			}),
		},
	})
	requestVerification(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Body({ schema: requestHostVerificationSchema })
		input: RequestHostVerificationDto
	): Promise<HostVerificationDto> {
		return this.profiles.requestVerification(context.organizationId, input);
	}
}
