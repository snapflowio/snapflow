/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, Get, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { SanctionedPersonAccess } from '../../auth/decorators/sanctioned-person-access.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { SuspendedAccess } from '../../organization/decorators/suspended-access.decorator';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import {
	type CreateSanctionsAppealDto,
	createSanctionsAppealSchema,
	type SanctionsAccountCheckDto,
	type SanctionsAppealDto,
	sanctionsAccountCheckSchema,
	sanctionsAppealSchema,
} from '../dto/sanctions/sanctions-appeal.dto';
import { SanctionsAppealService } from '../services/sanctions/sanctions-appeal.service';

const ANY_SUSPENSION = Object.values(OrganizationSuspensionKind);

@Controller('sanctions-appeals')
@ApiTags(OpenApiTag.LEGAL)
@AllowAuthMethods([AuthMethod.SESSION])
export class SanctionsAppealController {
	constructor(private readonly appeals: SanctionsAppealService) {}

	@Get('check')
	@SanctionedPersonAccess()
	@SuspendedAccess(...ANY_SUSPENSION)
	@ApiOperation({
		summary:
			'Show whether the active organization has an open account check, whether service is stopped for it and whether an appeal can be sent',
		operationId: 'getSanctionsAccountCheck',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sanctionsAccountCheckSchema,
	})
	check(
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<SanctionsAccountCheckDto> {
		return this.appeals.check(context.organizationId);
	}

	@Get()
	@SuspendedAccess(...ANY_SUSPENSION)
	@ApiOperation({
		summary: 'List the appeals the active organization sent against its checks',
		operationId: 'listSanctionsAppeals',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sanctionsAppealSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	list(
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<SanctionsAppealDto[]> {
		return this.appeals.list(context.organizationId);
	}

	@Post()
	@SuspendedAccess(...ANY_SUSPENSION)
	@ApiOperation({
		summary:
			'Ask Snapflow to correct an error: explain why the organization is not the listed person or company',
		operationId: 'createSanctionsAppeal',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: sanctionsAppealSchema,
	})
	@RequiredOrganizationPermissions({ billing: ['manage'] })
	create(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Body({ schema: createSanctionsAppealSchema })
		input: CreateSanctionsAppealDto
	): Promise<SanctionsAppealDto> {
		return this.appeals.create(context.organizationId, context.userId, input);
	}
}
