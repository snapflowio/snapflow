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
	ConflictException,
	Controller,
	Get,
	Headers,
	HttpStatus,
	Put,
} from '@nestjs/common';
import {
	ApiBearerAuth,
	ApiHeader,
	ApiOperation,
	ApiTags,
} from '@nestjs/swagger';
import { Audit } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { BillingBudgetErrorCode } from '../constants/billing-admission.constants';
import {
	type BillingBudgetDto,
	billingBudgetSchema,
	type UpdateBillingBudgetDto,
	updateBillingBudgetSchema,
} from '../dto/billing-budget.dto';
import { BillingBudgetService } from '../services/billing-budget.service';

@Controller('billing/budget')
@ApiTags(OpenApiTag.BILLING)
@ApiBearerAuth()
export class BillingBudgetController {
	constructor(private readonly budgets: BillingBudgetService) {}

	@Get()
	@ApiOperation({
		summary: 'Get the billing budget of the active organization',
		operationId: 'getBillingBudget',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: billingBudgetSchema })
	@RequiredOrganizationPermissions({ billing: ['read'] })
	budget(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<BillingBudgetDto> {
		return this.budgets.find(authContext.organizationId);
	}

	@Put()
	@ApiOperation({
		summary: 'Create or replace the billing budget of the active organization',
		operationId: 'updateBillingBudget',
	})
	@ApiHeader({
		...CustomHeaders.IF_MATCH,
		description:
			'The budget resourceVersion the change is based on; send "0" to create the first budget',
		required: true,
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: billingBudgetSchema })
	@RequiredOrganizationPermissions({ billing: ['manage'] })
	@Audit({ action: AuditAction.UPDATE, targetType: AuditTarget.BILLING })
	@AllowAuthMethods([AuthMethod.SESSION])
	updateBudget(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Headers(CustomHeaders.IF_MATCH.name) ifMatch: string | undefined,
		@Body({ schema: updateBillingBudgetSchema }) input: UpdateBillingBudgetDto
	): Promise<BillingBudgetDto> {
		return this.budgets.update(
			authContext,
			parseResourceVersion(ifMatch),
			input
		);
	}
}

function parseResourceVersion(value: string | undefined): number {
	const match = /^"?(\d+)"?$/.exec(value ?? '');
	if (!match)
		throw new ConflictException({
			code: BillingBudgetErrorCode.IF_MATCH_REQUIRED,
			message:
				'Send the budget resourceVersion as the If-Match header; fetch the budget first, or send "0" to create it',
		});
	return Number.parseInt(match[1], 10);
}
