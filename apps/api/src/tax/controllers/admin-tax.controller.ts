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
	Patch,
	Post,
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
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { TAX_EXPORT_DIGEST_HEADER } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import type { Response } from 'express';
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
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	TAX_DOCUMENT_CONTENT_TYPE,
	TAX_ROUTE,
} from '../constants/tax.constants';
import {
	type TaxFormHistoryDto,
	type TaxFormParamsDto,
	taxFormHistorySchema,
	taxFormParamsSchema,
} from '../dto/host-tax-profile.dto';
import {
	type AmendTaxFilingReferenceDto,
	amendTaxFilingReferenceSchema,
	type FileTaxCorrectionDto,
	type FileTaxYearDto,
	fileTaxCorrectionSchema,
	fileTaxYearSchema,
	type InvalidateTaxProfileParamsDto,
	invalidateTaxProfileParamsSchema,
	type TaxCorrectionPreviewDto,
	type TaxCorrectionQueryDto,
	type TaxFilingDto,
	type TaxPaperCopiesQueryDto,
	type TaxRecipientParamsDto,
	type TaxYearExportQueryDto,
	type TaxYearFiledDto,
	type TaxYearParamsDto,
	type TaxYearSummaryDto,
	taxCorrectionPreviewSchema,
	taxCorrectionQuerySchema,
	taxFilingSchema,
	taxPaperCopiesQuerySchema,
	taxRecipientParamsSchema,
	taxYearExportQuerySchema,
	taxYearFiledSchema,
	taxYearParamsSchema,
	taxYearSummarySchema,
	type UpdateTaxFilingDto,
	updateTaxFilingSchema,
} from '../dto/tax-year-export.dto';
import { HostTaxProfileService } from '../services/host-tax-profile.service';
import { TaxCorrectionService } from '../services/tax-correction.service';
import { TaxExportService } from '../services/tax-export.service';
import { TaxFilingService } from '../services/tax-filing.service';
import { TaxRecipientCopyService } from '../services/tax-recipient-copy.service';
import type {
	TaxDocumentFile,
	TaxExportFile,
} from '../types/tax-document.types';

const BINARY_RESPONSE = {
	status: HttpStatus.OK,
	schema: { type: 'string', format: 'binary' },
} as const;

const EXPORT_RESPONSE = {
	...BINARY_RESPONSE,
	headers: {
		[TAX_EXPORT_DIGEST_HEADER]: {
			description:
				'Digest of the returns in the file; send it back when the file is marked filed',
			schema: { type: 'string' },
		},
	},
} as const;

const yearFromRequest = (request: TypedRequest<unknown>) =>
	request.params?.year;

const organizationFromRequest = (request: TypedRequest<unknown>) =>
	request.params?.organizationId;

function csvFile(file: TaxExportFile, response: Response): StreamableFile {
	response.setHeader(TAX_EXPORT_DIGEST_HEADER, file.digest);
	return new StreamableFile(file.body, {
		type: TAX_DOCUMENT_CONTENT_TYPE.CSV,
		disposition: `attachment; filename="${file.filename}"`,
	});
}

function pdfFile(file: TaxDocumentFile): StreamableFile {
	return new StreamableFile(file.body, {
		type: TAX_DOCUMENT_CONTENT_TYPE.PDF,
		disposition: `attachment; filename="${file.filename}"`,
	});
}

@Controller(TAX_ROUTE.ADMIN)
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminTaxController {
	constructor(
		private readonly exports: TaxExportService,
		private readonly filings: TaxFilingService,
		private readonly corrections: TaxCorrectionService,
		private readonly copies: TaxRecipientCopyService,
		private readonly profiles: HostTaxProfileService
	) {}

	@Get('years/:year')
	@ApiOperation({
		summary:
			'List the hosts of a tax year that have a return or are over the reporting threshold, with their filing state',
		operationId: 'adminGetTaxYear',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: taxYearSummarySchema })
	summary(
		@Param({ schema: taxYearParamsSchema }) params: TaxYearParamsDto
	): Promise<TaxYearSummaryDto> {
		return this.filings.summary(params.year);
	}

	@Get('years/:year/export')
	@ApiOperation({
		summary:
			'Download one export file of a closed tax year as a CSV for the IRIS Taxpayer Portal bulk upload, with the full identification numbers. The file holds only the returns that are not filed yet, so a return that becomes reportable after its file was filed is exported alone. A file with no return left to file answers 404',
		operationId: 'adminExportTaxYear',
	})
	@ApiProduces(TAX_DOCUMENT_CONTENT_TYPE.CSV)
	@ApiResponse(EXPORT_RESPONSE)
	@Audit({
		action: AuditAction.EXPORT_TAX_YEAR,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: yearFromRequest,
		requestMetadata: {
			query: (request: TypedRequest<unknown>) => ({
				informationReturn: request.query?.informationReturn,
				part: request.query?.part,
			}),
		},
	})
	async export(
		@Param({ schema: taxYearParamsSchema }) params: TaxYearParamsDto,
		@Query({ schema: taxYearExportQuerySchema }) query: TaxYearExportQueryDto,
		@Res({ passthrough: true }) response: Response
	): Promise<StreamableFile> {
		return csvFile(await this.exports.exportCsv(params.year, query), response);
	}

	@Get('years/:year/recipients/:organizationId/form')
	@ApiOperation({
		summary: "Download a host's Form 1099 recipient copy",
		operationId: 'adminDownloadTaxRecipientCopy',
	})
	@ApiProduces(TAX_DOCUMENT_CONTENT_TYPE.PDF)
	@ApiResponse(BINARY_RESPONSE)
	@Audit({
		action: AuditAction.DOWNLOAD_TAX_FORM,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: (request) => request.params.organizationId,
		requestMetadata: { year: (request) => request.params.year },
	})
	async recipientCopy(
		@Param({ schema: taxRecipientParamsSchema }) params: TaxRecipientParamsDto
	): Promise<StreamableFile> {
		return pdfFile(
			await this.copies.recipientCopy(params.organizationId, params.year)
		);
	}

	@Get('years/:year/paper-copies')
	@ApiOperation({
		summary:
			'Download the Form 1099 recipient copies of a closed year that must be printed and mailed, one recipient per page, for the hosts without electronic delivery consent',
		operationId: 'adminDownloadTaxPaperCopies',
	})
	@ApiProduces(TAX_DOCUMENT_CONTENT_TYPE.PDF)
	@ApiResponse(BINARY_RESPONSE)
	@Audit({
		action: AuditAction.DOWNLOAD_TAX_FORM,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: yearFromRequest,
		requestMetadata: {
			query: (request: TypedRequest<unknown>) => ({
				part: request.query?.part,
			}),
		},
	})
	async paperCopies(
		@Param({ schema: taxYearParamsSchema }) params: TaxYearParamsDto,
		@Query({ schema: taxPaperCopiesQuerySchema }) query: TaxPaperCopiesQueryDto
	): Promise<StreamableFile> {
		return pdfFile(await this.copies.paperCopies(params.year, query.part));
	}

	@Post('years/:year/filing')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary:
			'Record that an export file of a closed year was filed in IRIS; every return of the file becomes filed with the confirmation number. Answers 409 when the returns of the file changed since it was downloaded and 404 when the file holds no return left to file',
		operationId: 'adminFileTaxYear',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: taxYearFiledSchema })
	@Audit({
		action: AuditAction.UPDATE_TAX_PROFILE,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: yearFromRequest,
		requestMetadata: {
			body: (request: TypedRequest<FileTaxYearDto>) => ({
				informationReturn: request.body?.informationReturn,
				part: request.body?.part,
				filingReference: request.body?.filingReference,
			}),
		},
	})
	fileYear(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param({ schema: taxYearParamsSchema }) params: TaxYearParamsDto,
		@Body({ schema: fileTaxYearSchema }) input: FileTaxYearDto
	): Promise<TaxYearFiledDto> {
		return this.filings.fileYear(params.year, input, context.userId);
	}

	@Patch('years/:year/recipients/:organizationId')
	@ApiOperation({
		summary:
			"Record a host's information return kind, or that it was filed in IRIS with its confirmation number. Answers 409 once the return is filed; a filed return only changes through a correction",
		operationId: 'adminUpdateTaxFiling',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: taxFilingSchema })
	@Audit({
		action: AuditAction.UPDATE_TAX_PROFILE,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: organizationFromRequest,
		requestMetadata: {
			body: (request: TypedRequest<UpdateTaxFilingDto>) => ({
				year: request.params?.year,
				informationReturn: request.body?.informationReturn,
				filingStatus: request.body?.filingStatus,
				filingReference: request.body?.filingReference,
			}),
		},
	})
	updateFiling(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param({ schema: taxRecipientParamsSchema }) params: TaxRecipientParamsDto,
		@Body({ schema: updateTaxFilingSchema }) input: UpdateTaxFilingDto
	): Promise<TaxFilingDto> {
		return this.filings.updateFiling(
			params.organizationId,
			params.year,
			input,
			context.userId
		);
	}

	@Get('years/:year/recipients/:organizationId/corrections/preview')
	@ApiOperation({
		summary:
			"Show what a corrected return of a filed return would hold: the year's amounts derived again from the posted earnings and reductions, and the recipient data of the tax form on file now, next to the latest filing. Nothing is stored. Answers 409 when the return was not filed yet",
		operationId: 'adminPreviewTaxCorrection',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: taxCorrectionPreviewSchema,
	})
	previewCorrection(
		@Param({ schema: taxRecipientParamsSchema }) params: TaxRecipientParamsDto,
		@Query({ schema: taxCorrectionQuerySchema }) query: TaxCorrectionQueryDto
	): Promise<TaxCorrectionPreviewDto> {
		return this.corrections.preview(params.organizationId, params.year, query);
	}

	@Get('years/:year/recipients/:organizationId/corrections/export')
	@ApiOperation({
		summary:
			'Download the corrected return of a filed return as a one-record CSV in the layout of the year export, with the full identification number, to enter as a correction in the IRIS Taxpayer Portal; when the form changes it is the new original return on the new form. Nothing is stored. Answers 409 when the return was not filed yet or nothing differs',
		operationId: 'adminExportTaxCorrection',
	})
	@ApiProduces(TAX_DOCUMENT_CONTENT_TYPE.CSV)
	@ApiResponse(EXPORT_RESPONSE)
	@Audit({
		action: AuditAction.EXPORT_TAX_YEAR,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: organizationFromRequest,
		requestMetadata: {
			query: (request: TypedRequest<unknown>) => ({
				year: request.params?.year,
				informationReturn: request.query?.informationReturn,
			}),
		},
	})
	async exportCorrection(
		@Param({ schema: taxRecipientParamsSchema }) params: TaxRecipientParamsDto,
		@Query({ schema: taxCorrectionQuerySchema }) query: TaxCorrectionQueryDto,
		@Res({ passthrough: true }) response: Response
	): Promise<StreamableFile> {
		return csvFile(
			await this.corrections.exportCsv(
				params.organizationId,
				params.year,
				query
			),
			response
		);
	}

	@Post('years/:year/recipients/:organizationId/corrections')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary:
			"Record a corrected return that was filed in IRIS for a filed return. The year's amounts are derived again from the posted earnings and reductions and the recipient data is taken from the tax form on file; the result is stored as a new filing that points at the one it corrects, and the filed one stays as it was. A corrected return on another form is two filings in IRIS and is stored as two: a correction of the filed return to zero on its form with voidFilingReference, then a replacement return on the new form with filingReference. Answers 409 when the return was not filed yet, nothing differs, or the corrected return is not the one the digest was given for, and 400 when voidFilingReference is missing for a form change or sent without one",
		operationId: 'adminFileTaxCorrection',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: taxFilingSchema })
	@Audit({
		action: AuditAction.UPDATE_TAX_PROFILE,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: organizationFromRequest,
		requestMetadata: {
			body: (request: TypedRequest<FileTaxCorrectionDto>) => ({
				year: request.params?.year,
				informationReturn: request.body?.informationReturn,
				digest: request.body?.digest,
				filingReference: request.body?.filingReference,
				voidFilingReference: request.body?.voidFilingReference,
			}),
		},
	})
	fileCorrection(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param({ schema: taxRecipientParamsSchema }) params: TaxRecipientParamsDto,
		@Body({ schema: fileTaxCorrectionSchema }) input: FileTaxCorrectionDto
	): Promise<TaxFilingDto> {
		return this.corrections.file(
			params.organizationId,
			params.year,
			input,
			context.userId
		);
	}

	@Post('years/:year/recipients/:organizationId/reference-amendments')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary:
			'Replace a wrongly recorded IRIS receipt ID of a filed return. Nothing is filed again: the latest filing is superseded by a new one that holds the same return with the right receipt ID, who amended it and why; the superseded one stays as it was. Answers 409 when the return was not filed yet or already holds this receipt ID',
		operationId: 'adminAmendTaxFilingReference',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: taxFilingSchema })
	@Audit({
		action: AuditAction.UPDATE_TAX_PROFILE,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: organizationFromRequest,
		requestMetadata: {
			body: (request: TypedRequest<AmendTaxFilingReferenceDto>) => ({
				year: request.params?.year,
				filingReference: request.body?.filingReference,
				note: request.body?.note,
			}),
		},
	})
	amendFilingReference(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param({ schema: taxRecipientParamsSchema }) params: TaxRecipientParamsDto,
		@Body({ schema: amendTaxFilingReferenceSchema })
		input: AmendTaxFilingReferenceDto
	): Promise<TaxFilingDto> {
		return this.corrections.amendReference(
			params.organizationId,
			params.year,
			input,
			context.userId
		);
	}

	@Post('years/:year/recipients/:organizationId/form')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary:
			"Take the host's tax form on file over into a tax year, also a closed one, after the host signed a new form; a year that already holds a Form W-9 keeps it unless the new form is a Form W-9. Answers 409 once the return is filed; a filed return takes a new form through a correction",
		operationId: 'adminRetakeTaxYearForm',
	})
	@ApiResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.UPDATE_TAX_PROFILE,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: organizationFromRequest,
		requestMetadata: {
			params: (request: TypedRequest<unknown>) => ({
				year: request.params?.year,
			}),
		},
	})
	retakeForm(
		@Param({ schema: taxRecipientParamsSchema }) params: TaxRecipientParamsDto
	): Promise<void> {
		return this.filings.retakeForm(params.organizationId, params.year);
	}

	@Get('profiles/:organizationId/forms')
	@ApiOperation({
		summary:
			'List every tax form an organization signed, newest first; a new signature never replaces an earlier form',
		operationId: 'adminListTaxForms',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: taxFormHistorySchema })
	forms(
		@Param({ schema: invalidateTaxProfileParamsSchema })
		params: InvalidateTaxProfileParamsDto
	): Promise<TaxFormHistoryDto> {
		return this.profiles.history(params.organizationId);
	}

	@Get('profiles/:organizationId/forms/:formId/document')
	@ApiOperation({
		summary:
			'Download one signed substitute tax form of an organization as a PDF, also a form a later signature replaced',
		operationId: 'adminDownloadTaxForm',
	})
	@ApiProduces(TAX_DOCUMENT_CONTENT_TYPE.PDF)
	@ApiResponse(BINARY_RESPONSE)
	@Audit({
		action: AuditAction.DOWNLOAD_TAX_FORM,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: organizationFromRequest,
		requestMetadata: {
			params: (request: TypedRequest<unknown>) => ({
				formId: request.params?.formId,
			}),
		},
	})
	async signedForm(
		@Param({ schema: taxFormParamsSchema }) params: TaxFormParamsDto
	): Promise<StreamableFile> {
		return pdfFile(
			await this.profiles.signedForm(params.organizationId, params.formId)
		);
	}

	@Post('profiles/:organizationId/invalidate')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary:
			"Mark a host's tax form invalid, for example after an IRS name and TIN mismatch notice; the host is asked for a new one",
		operationId: 'adminInvalidateTaxProfile',
	})
	@ApiResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.UPDATE_TAX_PROFILE,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: organizationFromRequest,
	})
	invalidate(
		@Param({ schema: invalidateTaxProfileParamsSchema })
		params: InvalidateTaxProfileParamsDto
	): Promise<void> {
		return this.profiles.invalidate(params.organizationId);
	}
}
