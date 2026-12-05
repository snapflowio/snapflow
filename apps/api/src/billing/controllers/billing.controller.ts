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
	Param,
	ParseUUIDPipe,
	Put,
	Query,
	Res,
} from '@nestjs/common';
import {
	ApiBearerAuth,
	ApiHeader,
	ApiOperation,
	ApiProduces,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import { csvDocument } from '@snapflow/contracts';
import type { Response } from 'express';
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
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import {
	BILLING_EXPORT_SCHEMA_VERSION,
	BillingExportFormat,
} from '../constants/billing.constants';
import { BillingBudgetErrorCode } from '../constants/billing-admission.constants';
import {
	type BillingBudgetDto,
	billingBudgetSchema,
	type UpdateBillingBudgetDto,
	updateBillingBudgetSchema,
} from '../dto/billing-budget.dto';
import {
	type BillingConfigDto,
	billingConfigSchema,
} from '../dto/billing-config.dto';
import {
	type BillingLineItemDto,
	type BillingLineItemPageDto,
	billingLineItemPageSchema,
	billingLineItemSchema,
	type ExportBillingQueryDto,
	exportBillingQuerySchema,
	type ListBillingUsageQueryDto,
	listBillingUsageQuerySchema,
} from '../dto/billing-line-item.dto';
import {
	type BillingOverviewDto,
	billingOverviewSchema,
} from '../dto/billing-overview.dto';
import {
	type BillingSandboxUsageDto,
	type BillingSandboxUsagePageDto,
	billingSandboxUsagePageSchema,
	billingSandboxUsageSchema,
	type ListBillingSandboxUsageQueryDto,
	listBillingSandboxUsageQuerySchema,
	type SandboxBillingSummaryDto,
	sandboxBillingSummarySchema,
} from '../dto/billing-sandbox-usage.dto';
import { BillingBudgetService } from '../services/billing-budget.service';
import { BillingConfigService } from '../services/billing-config.service';
import { BillingOverviewService } from '../services/billing-overview.service';
import { BillingLineQueryService } from '../services/line-item/billing-line-query.service';
import { billingExportRow } from '../utils/reporting/billing-export.util';

@Controller('billing')
@ApiTags(OpenApiTag.BILLING)
@ApiBearerAuth()
export class BillingController {
	constructor(
		private readonly overviews: BillingOverviewService,
		private readonly lineQueries: BillingLineQueryService,
		private readonly budgets: BillingBudgetService,
		private readonly config: BillingConfigService
	) {}

	@Get('config')
	@ApiOperation({
		summary: 'Get the customer-facing billing configuration',
		operationId: 'getBillingConfig',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: billingConfigSchema })
	@RequiredAnyOrganizationPermissions({
		billing: ['read'],
		payouts: ['read'],
	})
	billingConfig(): Promise<BillingConfigDto> {
		return this.config.get();
	}

	@Get('overview')
	@ApiOperation({
		summary: 'Get the consistent billing overview of the active organization',
		operationId: 'getBillingOverview',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: billingOverviewSchema })
	@RequiredOrganizationPermissions({ billing: ['read'] })
	overview(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<BillingOverviewDto> {
		return this.overviews.overview(authContext.organizationId);
	}

	@Get('usage')
	@ApiOperation({
		summary: 'List canonical billing line items',
		operationId: 'listBillingUsage',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: billingLineItemPageSchema,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	usage(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listBillingUsageQuerySchema })
		query: ListBillingUsageQueryDto
	): Promise<BillingLineItemPageDto> {
		return this.lineQueries.usage(authContext.organizationId, query);
	}

	@Get('usage/sandboxes')
	@ApiOperation({
		summary: 'List billing usage aggregated per sandbox',
		operationId: 'listBillingSandboxUsage',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: billingSandboxUsagePageSchema,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	sandboxUsage(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listBillingSandboxUsageQuerySchema })
		query: ListBillingSandboxUsageQueryDto
	): Promise<BillingSandboxUsagePageDto> {
		return this.lineQueries.sandboxUsage(authContext.organizationId, query);
	}

	@Get('usage/sandboxes/:sandboxId')
	@ApiOperation({
		summary: 'Get the billing usage of one sandbox',
		operationId: 'getBillingSandboxUsage',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: billingSandboxUsageSchema,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	sandboxUsageSummary(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string
	): Promise<BillingSandboxUsageDto> {
		return this.lineQueries.sandboxUsageSummary(
			authContext.organizationId,
			sandboxId
		);
	}

	@Get('sandboxes/:sandboxId')
	@ApiOperation({
		summary: 'Get immutable placement pricing and live sandbox accrual',
		operationId: 'getSandboxBillingSummary',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sandboxBillingSummarySchema,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	sandboxSummary(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxId') sandboxId: string
	): Promise<SandboxBillingSummaryDto> {
		return this.lineQueries.sandboxSummary(
			authContext.organizationId,
			sandboxId
		);
	}

	@Get('usage/export')
	@ApiOperation({
		summary: 'Export canonical billing lines',
		operationId: 'exportBillingUsage',
	})
	@ApiProduces('text/csv', 'application/json')
	@ApiResponse({ status: HttpStatus.OK, schema: { type: 'string' } })
	@RequiredOrganizationPermissions({ billing: ['read'] })
	async exportUsage(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: exportBillingQuerySchema }) query: ExportBillingQueryDto,
		@Res({ passthrough: true }) response: Response
	): Promise<string> {
		const lines = await this.lineQueries.exportUsage(
			authContext.organizationId,
			query
		);
		const rows = lines.map(billingExportRow);
		const json = query.format === BillingExportFormat.JSON;
		response.type(json ? 'application/json' : 'text/csv');
		response.attachment(`snapflow-billing-usage.${query.format}`);
		return json
			? JSON.stringify({
					schemaVersion: BILLING_EXPORT_SCHEMA_VERSION,
					items: rows,
				})
			: csvDocument(rows);
	}

	@Get('usage/:lineItemId')
	@ApiOperation({
		summary: 'Get a canonical billing line item',
		operationId: 'getBillingLineItem',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: billingLineItemSchema })
	@RequiredOrganizationPermissions({ billing: ['read'] })
	line(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('lineItemId', ParseUUIDPipe) lineItemId: string
	): Promise<BillingLineItemDto> {
		return this.lineQueries.line(authContext.organizationId, lineItemId);
	}

	@Get('budget')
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

	@Put('budget')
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
