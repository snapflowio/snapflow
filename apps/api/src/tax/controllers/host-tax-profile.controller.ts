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
	Put,
	Req,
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
import { CLIENT_IP_HEADER } from '../../common/constants/client-ip.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { activeOrganizationId } from '../../organization/utils/active-organization.util';
import {
	TAX_DOCUMENT_CONTENT_TYPE,
	TAX_ROUTE,
} from '../constants/tax.constants';
import {
	type HostTaxProfileDto,
	type HostTaxProfileSubmissionDto,
	hostTaxProfileSchema,
	hostTaxProfileSubmissionSchema,
	type TaxRecipientCopyParamsDto,
	taxRecipientCopyParamsSchema,
} from '../dto/host-tax-profile.dto';
import { HostTaxProfileService } from '../services/host-tax-profile.service';
import { TaxRecipientCopyService } from '../services/tax-recipient-copy.service';
import type { TaxDocumentFile } from '../types/tax-document.types';

const PDF_RESPONSE = {
	status: HttpStatus.OK,
	schema: { type: 'string', format: 'binary' },
} as const;

function pdfFile(file: TaxDocumentFile): StreamableFile {
	return new StreamableFile(file.body, {
		type: TAX_DOCUMENT_CONTENT_TYPE.PDF,
		disposition: `attachment; filename="${file.filename}"`,
	});
}

@Controller(TAX_ROUTE.HOST)
@ApiTags(OpenApiTag.HOST_PROFILE)
export class HostTaxProfileController {
	constructor(
		private readonly profiles: HostTaxProfileService,
		private readonly copies: TaxRecipientCopyService
	) {}

	@Get()
	@ApiOperation({
		summary:
			"Get the status of the organization's host tax form, the forms it can sign and their certification text",
		operationId: 'getHostTaxProfile',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: hostTaxProfileSchema })
	@RequiredOrganizationPermissions({ payouts: ['read'] })
	get(
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<HostTaxProfileDto> {
		return this.profiles.get(context.organizationId);
	}

	@Put()
	@AllowAuthMethods([AuthMethod.SESSION])
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary:
			'Sign and submit a Form W-9, W-8BEN or W-8BEN-E; the identification number is stored encrypted and never returned',
		operationId: 'submitHostTaxProfile',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: hostTaxProfileSchema })
	@RequiredOrganizationPermissions({ payouts: ['manage'] })
	@Audit({
		action: AuditAction.UPDATE_TAX_PROFILE,
		targetType: AuditTarget.TAX_PROFILE,
		targetIdFromRequest: activeOrganizationId,
		requestMetadata: {
			body: (request: TypedRequest<HostTaxProfileSubmissionDto>) => ({
				formKind: request.body?.formKind,
				country: request.body?.country,
				electronicDeliveryConsent: request.body?.electronicDeliveryConsent,
			}),
		},
	})
	submit(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Body({ schema: hostTaxProfileSubmissionSchema })
		input: HostTaxProfileSubmissionDto,
		@Req() request: Request
	): Promise<HostTaxProfileDto> {
		return this.profiles.submit(context, input, {
			ipAddress: request.get(CLIENT_IP_HEADER) ?? null,
		});
	}

	@Get('form')
	@ThrottlerScope(RateLimitThrottler.BILLING_DOCUMENTS)
	@ApiOperation({
		summary: 'Download the signed substitute tax form on file as a PDF',
		operationId: 'downloadHostTaxForm',
	})
	@ApiProduces(TAX_DOCUMENT_CONTENT_TYPE.PDF)
	@ApiResponse(PDF_RESPONSE)
	@AllowAuthMethods([AuthMethod.SESSION])
	@RequiredOrganizationPermissions({ payouts: ['manage'] })
	async signedForm(
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<StreamableFile> {
		return pdfFile(await this.profiles.signedForm(context.organizationId));
	}

	@Get('years/:year/form')
	@ThrottlerScope(RateLimitThrottler.BILLING_DOCUMENTS)
	@ApiOperation({
		summary:
			"Download the organization's Form 1099 recipient copy for a closed year",
		operationId: 'downloadHostTaxRecipientCopy',
	})
	@ApiProduces(TAX_DOCUMENT_CONTENT_TYPE.PDF)
	@ApiResponse(PDF_RESPONSE)
	@AllowAuthMethods([AuthMethod.SESSION])
	@RequiredOrganizationPermissions({ payouts: ['manage'] })
	async recipientCopy(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param({ schema: taxRecipientCopyParamsSchema })
		params: TaxRecipientCopyParamsDto
	): Promise<StreamableFile> {
		return pdfFile(
			await this.copies.recipientCopy(context.organizationId, params.year)
		);
	}
}
