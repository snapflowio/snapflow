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
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	StreamableFile,
} from '@nestjs/common';
import {
	ApiOperation,
	ApiProduces,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';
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
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import { CONSUMPTION_TAX_REPORT_CONTENT_TYPE } from '../constants/consumption-tax-report.constants';
import {
	type ConsumptionTaxRemittanceDto,
	type ConsumptionTaxRemittanceParamsDto,
	type ConsumptionTaxRemittancesDto,
	consumptionTaxRemittanceParamsSchema,
	consumptionTaxRemittanceSchema,
	consumptionTaxRemittancesSchema,
	type RecordConsumptionTaxRemittanceDto,
	type ReverseConsumptionTaxRemittanceDto,
	recordConsumptionTaxRemittanceSchema,
	reverseConsumptionTaxRemittanceSchema,
} from '../dto/consumption-tax-remittance.dto';
import {
	type ConsumptionTaxQuarterParamsDto,
	type ConsumptionTaxReportDto,
	consumptionTaxQuarterParamsSchema,
	consumptionTaxReportSchema,
} from '../dto/consumption-tax-report.dto';
import { ConsumptionTaxRemittanceService } from '../services/consumption-tax-remittance.service';
import { ConsumptionTaxReportService } from '../services/consumption-tax-report.service';
import { UsageReconciliationService } from '../services/usage/usage-reconciliation.service';

@Controller('admin/billing')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminBillingController {
	constructor(
		private readonly reconciliation: UsageReconciliationService,
		private readonly taxReports: ConsumptionTaxReportService,
		private readonly taxRemittances: ConsumptionTaxRemittanceService
	) {}

	@Get('consumption-tax/:quarter')
	@ApiOperation({
		summary:
			'Get the VAT return of a quarter (the OSS and UK returns): the settled VAT per country, the corrections to earlier filed quarters, and the consumer revenue without VAT per country and region. Frozen once filed, provisional before',
		operationId: 'getConsumptionTaxReport',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: consumptionTaxReportSchema,
	})
	consumptionTaxReport(
		@Param({ schema: consumptionTaxQuarterParamsSchema })
		params: ConsumptionTaxQuarterParamsDto
	): Promise<ConsumptionTaxReportDto> {
		return this.taxReports.report(params.quarter);
	}

	@Post('consumption-tax/:quarter/filing')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary:
			'Mark the VAT return of an ended quarter as filed: its figures are frozen as they are now, and every later change to the quarter moves into the corrections of the next return. Filing twice returns the same frozen return',
		operationId: 'fileConsumptionTaxReturn',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: consumptionTaxReportSchema,
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description: 'The quarter has not ended (code consumption_tax_period_open)',
	})
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.BILLING,
		requestMetadata: {
			quarter: (request: Request) => request.params.quarter,
		},
	})
	fileConsumptionTaxReturn(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param({ schema: consumptionTaxQuarterParamsSchema })
		params: ConsumptionTaxQuarterParamsDto
	): Promise<ConsumptionTaxReportDto> {
		return this.taxReports.file(params.quarter, context.userId);
	}

	@Get('consumption-tax/:quarter/csv')
	@ApiOperation({
		summary:
			'Download the VAT return of a quarter as a CSV; the file name ends in -provisional until the return is filed',
		operationId: 'downloadConsumptionTaxReport',
	})
	@ApiProduces(CONSUMPTION_TAX_REPORT_CONTENT_TYPE)
	@ApiResponse({
		status: HttpStatus.OK,
		schema: { type: 'string', format: 'binary' },
	})
	async downloadConsumptionTaxReport(
		@Param({ schema: consumptionTaxQuarterParamsSchema })
		params: ConsumptionTaxQuarterParamsDto
	): Promise<StreamableFile> {
		const document = await this.taxReports.csv(params.quarter);
		return new StreamableFile(document.body, {
			type: document.contentType,
			disposition: `attachment; filename="${document.filename}"`,
		});
	}

	@Get('consumption-tax/:quarter/remittances')
	@ApiOperation({
		summary:
			'List the VAT payments recorded for a quarter with what the quarter charged, what is paid and what is still open',
		operationId: 'listConsumptionTaxRemittances',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: consumptionTaxRemittancesSchema,
	})
	consumptionTaxRemittances(
		@Param({ schema: consumptionTaxQuarterParamsSchema })
		params: ConsumptionTaxQuarterParamsDto
	): Promise<ConsumptionTaxRemittancesDto> {
		return this.taxRemittances.list(params.quarter);
	}

	@Post('consumption-tax/:quarter/remittances')
	@ApiOperation({
		summary:
			'Record that VAT of a filed return was paid to the tax authority; it leaves the VAT liability and the treasury in the ledger, and the same payment reference is recorded once',
		operationId: 'recordConsumptionTaxRemittance',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: consumptionTaxRemittanceSchema,
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description:
			'The return of the quarter is not filed (code consumption_tax_period_unfiled), the payment reference is recorded for the quarter with another amount (code consumption_tax_remittance_reference_reused), or the amount is more than the return or the ledger still owes (code consumption_tax_remittance_exceeds_due)',
	})
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.BILLING,
		targetIdFromResult: (result: ConsumptionTaxRemittanceDto) => result.id,
		requestMetadata: {
			quarter: (request: Request) => request.params.quarter,
			body: (request: TypedRequest<RecordConsumptionTaxRemittanceDto>) => ({
				amountMicroUsd: request.body?.amountMicroUsd,
				paymentReference: request.body?.paymentReference,
			}),
		},
	})
	recordConsumptionTaxRemittance(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param({ schema: consumptionTaxQuarterParamsSchema })
		params: ConsumptionTaxQuarterParamsDto,
		@Body({ schema: recordConsumptionTaxRemittanceSchema })
		input: RecordConsumptionTaxRemittanceDto
	): Promise<ConsumptionTaxRemittanceDto> {
		return this.taxRemittances.record(params.quarter, input, context.userId);
	}

	@Post('consumption-tax/:quarter/remittances/:remittanceId/reverse')
	@ApiOperation({
		summary:
			'Take back a wrongly recorded VAT payment with a reversing row: the amount returns to the VAT liability and leaves the spendable margin, the recorded row stays, and its payment reference can be recorded again. Reversing twice returns the same reversal',
		operationId: 'reverseConsumptionTaxRemittance',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: consumptionTaxRemittanceSchema,
	})
	@ApiResponse({
		status: HttpStatus.NOT_FOUND,
		description:
			'The quarter has no such recorded payment (code consumption_tax_remittance_not_found)',
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description:
			'The row is itself a reversal (code consumption_tax_remittance_not_reversible)',
	})
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.BILLING,
		targetIdFromResult: (result: ConsumptionTaxRemittanceDto) => result.id,
		requestMetadata: {
			quarter: (request: Request) => request.params.quarter,
			reversesRemittanceId: (request: Request) => request.params.remittanceId,
			body: (request: TypedRequest<ReverseConsumptionTaxRemittanceDto>) => ({
				note: request.body?.note,
			}),
		},
	})
	reverseConsumptionTaxRemittance(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param({ schema: consumptionTaxRemittanceParamsSchema })
		params: ConsumptionTaxRemittanceParamsDto,
		@Body({ schema: reverseConsumptionTaxRemittanceSchema })
		input: ReverseConsumptionTaxRemittanceDto
	): Promise<ConsumptionTaxRemittanceDto> {
		return this.taxRemittances.reverse(
			params.quarter,
			params.remittanceId,
			input,
			context.userId
		);
	}

	@Post('usage/:billableUsageId/resolve-held')
	@ApiOperation({
		summary:
			'Settle billable usage held for review on its attested receipts, crediting the shortfall',
		operationId: 'resolveHeldBillableUsage',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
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
