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
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Audit } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import { UsageReconciliationService } from '../services/usage/usage-reconciliation.service';

@Controller('admin/billing')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminBillingController {
	constructor(private readonly reconciliation: UsageReconciliationService) {}

	@Post('usage/:billableUsageId/resolve-held')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary:
			'Settle billable usage held for review on its attested receipts, crediting the shortfall',
		operationId: 'resolveHeldBillableUsage',
	})
	@ApiResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.BILLING,
		targetIdFromRequest: (request: Request) => request.params.billableUsageId,
	})
	async resolveHeldBillableUsage(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('billableUsageId', ParseUUIDPipe) billableUsageId: string
	): Promise<void> {
		await this.reconciliation.resolveHeld(billableUsageId, context.userId);
	}
}
