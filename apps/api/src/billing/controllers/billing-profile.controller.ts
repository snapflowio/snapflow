/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, Get, HttpStatus, Put, Req } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { CLIENT_IP_HEADER } from '../../common/constants/client-ip.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { SuspendedAccess } from '../../organization/decorators/suspended-access.decorator';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import {
	type BillingProfileDto,
	type BillingTaxEvidenceDto,
	billingProfileSchema,
	billingTaxEvidenceSchema,
	type UpdateBillingProfileDto,
	updateBillingProfileSchema,
} from '../dto/billing-profile.dto';
import { BillingProfileService } from '../services/billing-profile.service';

@Controller('billing/profile')
@ApiTags(OpenApiTag.BILLING)
export class BillingProfileController {
	constructor(private readonly profiles: BillingProfileService) {}

	@Get()
	@SuspendedAccess(
		OrganizationSuspensionKind.CONTRACT_ENDED,
		OrganizationSuspensionKind.PAYMENT_REVIEW
	)
	@ApiOperation({
		summary: 'Get the billing details printed on the receipts',
		operationId: 'getBillingProfile',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: billingProfileSchema })
	@ApiResponse({
		status: HttpStatus.NOT_FOUND,
		description:
			'The organization has no billing details yet (code billing_profile_not_found)',
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	getBillingProfile(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<BillingProfileDto> {
		return this.profiles.get(authContext);
	}

	@Get('history')
	@ApiOperation({
		summary:
			'List the tax details the organization has had, newest first: who paid, the declared country and the VAT number with its check result. They are kept with the financial records to show why each charge carried VAT or none',
		operationId: 'listBillingTaxEvidence',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: billingTaxEvidenceSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	listBillingTaxEvidence(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<BillingTaxEvidenceDto[]> {
		return this.profiles.history(authContext);
	}

	@Put()
	@ApiOperation({
		summary:
			'Declare who pays (a consumer or a business) and where they live, and set the billing details printed on receipts issued from now on; issued receipts keep the details they were issued with. The customer type and the country are declared in a signed-in dashboard session, which also records the country of the browser; an API key can change the name, the address and the tax ID. An EU VAT number is checked in VIES and a UK VAT number with HMRC first; every change is recorded in the audit log and the tax details are kept as history',
		operationId: 'updateBillingProfile',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: billingProfileSchema })
	@ApiResponse({
		status: HttpStatus.BAD_REQUEST,
		description:
			'A business without a legal name (billing_legal_name_required), a consumer with a tax ID (billing_tax_id_business_only), or a VAT number the register (VIES for the EU, HMRC for the UK) does not know (billing_vat_id_invalid)',
	})
	@ApiResponse({
		status: HttpStatus.FORBIDDEN,
		description:
			'An API key tried to make the first declaration or to change the customer type or the country (billing_declaration_session_required), or the declared country is under sanctions (sanctioned_region)',
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description:
			'The billing details were changed at the same time (billing_profile_changed); read them and save again',
	})
	@RequiredOrganizationPermissions({ billing: ['manage'] })
	@RefuseSanctionedRegions()
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.BILLING,
		requestMetadata: {
			body: (request: TypedRequest<UpdateBillingProfileDto>) => ({
				customerType: request.body?.customerType,
				country: request.body?.country,
			}),
		},
	})
	updateBillingProfile(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: updateBillingProfileSchema })
		input: UpdateBillingProfileDto,
		@Req() request: Request
	): Promise<BillingProfileDto> {
		return this.profiles.update(
			authContext,
			input,
			request.get(CLIENT_IP_HEADER) ?? null
		);
	}
}
