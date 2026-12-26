/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, Get, HttpStatus, Param } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { SuspendedAccess } from '../../organization/decorators/suspended-access.decorator';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import { STATEMENT_MONTH_EXAMPLE } from '../constants/billing-statement.constants';
import {
	type BillingStatementDto,
	type BillingStatementSummaryDto,
	billingStatementSchema,
	billingStatementSummarySchema,
} from '../dto/billing-statement.dto';
import { BillingStatementService } from '../services/billing-statement.service';

@Controller('billing/statements')
@ApiTags(OpenApiTag.BILLING)
@SuspendedAccess(
	OrganizationSuspensionKind.CONTRACT_ENDED,
	OrganizationSuspensionKind.PAYMENT_REVIEW
)
export class BillingStatementController {
	constructor(private readonly statements: BillingStatementService) {}

	@Get()
	@ApiOperation({
		summary: 'List the monthly statements of the active organization',
		operationId: 'listBillingStatements',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: billingStatementSummarySchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	listBillingStatements(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<BillingStatementSummaryDto[]> {
		return this.statements.list(authContext.organizationId);
	}

	@Get(':month')
	@ApiOperation({
		summary: 'Get the monthly statement derived from the ledger',
		operationId: 'getBillingStatement',
	})
	@ApiParam({
		name: 'month',
		description: 'Month as YYYY-MM',
		example: STATEMENT_MONTH_EXAMPLE,
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: billingStatementSchema,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	getBillingStatement(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('month') month: string
	): Promise<BillingStatementDto> {
		return this.statements.get(authContext.organizationId, month);
	}
}
