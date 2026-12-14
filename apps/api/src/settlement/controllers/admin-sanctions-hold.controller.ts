/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Controller,
	Get,
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Audit } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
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
import {
	type SanctionsHoldDto,
	sanctionsHoldSchema,
} from '../dto/sanctions-hold.dto';
import { SanctionsHoldService } from '../services/funds/sanctions-hold.service';

@Controller('admin/sanctions-holds')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminSanctionsHoldController {
	constructor(private readonly holds: SanctionsHoldService) {}

	@Get()
	@ApiOperation({
		summary:
			'List deposits from sanctioned third-party payers held out of what their team can spend',
		operationId: 'adminListSanctionsHolds',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sanctionsHoldSchema,
		isArray: true,
	})
	list(): Promise<SanctionsHoldDto[]> {
		return this.holds.active();
	}

	@Post(':holdId/release')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary:
			'Release a sanctions hold after compliance review so the team can spend the deposit',
		operationId: 'adminReleaseSanctionsHold',
	})
	@ApiParam({ name: 'holdId', description: 'Sanctions hold ID' })
	@ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Released' })
	@Audit({
		action: AuditAction.RELEASE_SANCTIONS_HOLD,
		targetType: AuditTarget.SANCTIONS_HOLD,
		targetIdFromRequest: (request: Request) => request.params.holdId,
	})
	release(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('holdId', ParseUUIDPipe) holdId: string
	): Promise<void> {
		return this.holds.release(holdId, context.userId);
	}
}
