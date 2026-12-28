/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Readable } from 'node:stream';
import {
	Controller,
	Get,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Query,
	Res,
	StreamableFile,
} from '@nestjs/common';
import {
	ApiOperation,
	ApiProduces,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { JsonStreamStringify } from 'json-stream-stringify';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import { SuspendedAccess } from '../../organization/decorators/suspended-access.decorator';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import { BillingExportFormat } from '../constants/billing.constants';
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
	type BillingMonthlySpendDto,
	type BillingMonthlySpendQueryDto,
	billingMonthlySpendQuerySchema,
	billingMonthlySpendSchema,
} from '../dto/billing-monthly-spend.dto';
import {
	type BillingOverviewDto,
	billingOverviewSchema,
} from '../dto/billing-overview.dto';
import {
	type BillingProjectUsageQueryDto,
	type BillingProjectUsageReportDto,
	billingProjectUsageQuerySchema,
	billingProjectUsageReportSchema,
} from '../dto/billing-project-usage.dto';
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
import { BillingConfigService } from '../services/billing-config.service';
import { BillingOverviewService } from '../services/billing-overview.service';
import { BillingLineQueryService } from '../services/line-item/billing-line-query.service';
import {
	billingExportCsv,
	billingExportRows,
} from '../utils/reporting/billing-export.util';

@Controller('billing')
@ApiTags(OpenApiTag.BILLING)
@SuspendedAccess(
	OrganizationSuspensionKind.CONTRACT_ENDED,
	OrganizationSuspensionKind.PAYMENT_REVIEW
)
export class BillingController {
	constructor(
		private readonly overviews: BillingOverviewService,
		private readonly lineQueries: BillingLineQueryService,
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

	@Get('spend/monthly')
	@ApiOperation({
		summary:
			'Get the effective usage of the active organization per UTC calendar month',
		operationId: 'getBillingMonthlySpend',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: billingMonthlySpendSchema,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	monthlySpend(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: billingMonthlySpendQuerySchema })
		query: BillingMonthlySpendQueryDto
	): Promise<BillingMonthlySpendDto> {
		return this.overviews.monthlySpend(
			authContext.organizationId,
			query.months
		);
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

	@Get('usage/projects')
	@ApiOperation({
		summary: 'Get billing usage per project, environment and service',
		operationId: 'getBillingProjectUsage',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: billingProjectUsageReportSchema,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	projectUsage(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: billingProjectUsageQuerySchema })
		query: BillingProjectUsageQueryDto
	): Promise<BillingProjectUsageReportDto> {
		return this.lineQueries.projectUsage(authContext.organizationId, query);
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
	): Promise<StreamableFile> {
		const { organizationId } = authContext;
		const accountName =
			await this.lineQueries.billingAccountName(organizationId);
		const pages = this.lineQueries.exportUsage(organizationId, query);
		const json = query.format === BillingExportFormat.JSON;
		response.type(json ? 'application/json' : 'text/csv');
		response.attachment(`snapflow-billing-usage.${query.format}`);
		return new StreamableFile(
			json
				? new JsonStreamStringify({
						items: Readable.from(billingExportRows(pages, accountName)),
					})
				: Readable.from(billingExportCsv(pages, accountName))
		);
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
}
