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
	Post,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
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
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import {
	type OrganizationSuspensionDto,
	organizationSuspensionSchema,
} from '../../organization/dto/organization-suspension.dto';
import { OrganizationSuspensionService } from '../../organization/services/organization-suspension.service';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	ORGANIZATION_ID_PARAM,
	ORGANIZATION_TARGET,
} from '../constants/admin-organization.constants';
import {
	type AdminOrganizationDto,
	type AdminOrganizationListQueryDto,
	type AdminOrganizationPageDto,
	adminOrganizationListQuerySchema,
	adminOrganizationPageSchema,
	adminOrganizationSchema,
} from '../dto/admin-organization.dto';
import { AdminOrganizationService } from '../services/admin-organization.service';

@Controller('admin/organizations')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminOrganizationController {
	constructor(
		private readonly organizations: AdminOrganizationService,
		private readonly suspensions: OrganizationSuspensionService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List and search organizations',
		operationId: 'adminListOrganizations',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminOrganizationPageSchema,
	})
	list(
		@Query({ schema: adminOrganizationListQuerySchema })
		query: AdminOrganizationListQueryDto
	): Promise<AdminOrganizationPageDto> {
		return this.organizations.list(query);
	}

	@Get(':organizationId')
	@ApiOperation({
		summary: 'Get an organization',
		operationId: 'adminGetOrganization',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminOrganizationSchema,
	})
	get(
		@Param('organizationId', ParseUUIDPipe) organizationId: string
	): Promise<AdminOrganizationDto> {
		return this.organizations.get(organizationId);
	}

	@Post(':organizationId/suspend')
	@ApiOperation({
		summary: 'Suspend an organization',
		operationId: 'adminSuspendOrganization',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.SUSPEND,
		...ORGANIZATION_TARGET,
		requestMetadata: {
			body: (request: TypedRequest<OrganizationSuspensionDto>) => ({
				...request.body,
			}),
		},
	})
	async suspend(
		@Param('organizationId', ParseUUIDPipe) organizationId: string,
		@Body({ schema: organizationSuspensionSchema })
		suspension: OrganizationSuspensionDto
	): Promise<void> {
		await this.suspensions.suspend(organizationId, suspension);
	}

	@Post(':organizationId/unsuspend')
	@ApiOperation({
		summary: 'Lift the suspension of an organization',
		operationId: 'adminUnsuspendOrganization',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({ action: AuditAction.UNSUSPEND, ...ORGANIZATION_TARGET })
	async unsuspend(
		@Param('organizationId', ParseUUIDPipe) organizationId: string
	): Promise<void> {
		await this.suspensions.unsuspend(organizationId);
	}
}
