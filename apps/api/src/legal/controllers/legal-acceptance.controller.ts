/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, Get, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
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
import { SanctionedPersonAccess } from '../../auth/decorators/sanctioned-person-access.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	LEGAL_ACCEPTANCES_ROUTE,
	LEGAL_ROUTE,
} from '../constants/legal-acceptance.constants';
import { TermsAcceptanceExempt } from '../decorators/terms-acceptance-exempt.decorator';
import {
	type CreateLegalAcceptanceDto,
	createLegalAcceptanceSchema,
	type LegalAcceptanceDto,
	type LegalAcceptanceStateDto,
	legalAcceptanceSchema,
	legalAcceptanceStateSchema,
	toLegalAcceptanceDto,
} from '../dto/legal-acceptance.dto';
import { LegalAcceptanceService } from '../services/legal-acceptance.service';
import { acceptanceClient } from '../utils/acceptance-client.util';

@Controller(LEGAL_ROUTE)
@ApiTags(OpenApiTag.LEGAL)
@AllowAuthMethods([AuthMethod.SESSION, AuthMethod.API_KEY])
@SanctionedPersonAccess()
export class LegalAcceptanceController {
	constructor(private readonly acceptances: LegalAcceptanceService) {}

	@Get(LEGAL_ACCEPTANCES_ROUTE)
	@ApiOperation({
		summary:
			'Get the latest acceptance of each document by the user and the active organization',
		operationId: 'listLegalAcceptances',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: legalAcceptanceStateSchema,
		isArray: true,
	})
	list(
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<LegalAcceptanceStateDto[]> {
		return this.acceptances.states(context);
	}

	@Post(LEGAL_ACCEPTANCES_ROUTE)
	@TermsAcceptanceExempt()
	@AllowAuthMethods([AuthMethod.SESSION])
	@ApiOperation({
		summary: 'Accept the current or upcoming version of a legal document',
		operationId: 'acceptLegalDocument',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: legalAcceptanceSchema,
	})
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.LEGAL_ACCEPTANCE,
		targetIdFromResult: (result: LegalAcceptanceDto) => result.id,
		requestMetadata: {
			body: (request: TypedRequest<CreateLegalAcceptanceDto>) => ({
				kind: request.body?.kind,
				version: request.body?.version,
				organizationId: request.body?.organizationId,
			}),
		},
	})
	async accept(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Body({ schema: createLegalAcceptanceSchema })
		input: CreateLegalAcceptanceDto,
		@Req() request: Request
	): Promise<LegalAcceptanceDto> {
		return toLegalAcceptanceDto(
			await this.acceptances.accept(context, input, acceptanceClient(request))
		);
	}
}
