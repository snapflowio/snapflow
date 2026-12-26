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
	ParseUUIDPipe,
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { ForbidImpersonation } from '../../auth/decorators/forbid-impersonation.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredAnyOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type AbuseAppealDto,
	abuseAppealSchema,
} from '../dto/abuse-appeal.dto';
import {
	type AppealAbuseDecisionDto,
	appealAbuseDecisionSchema,
} from '../dto/abuse-report-intake.dto';
import { AbuseCaseAccessGuard } from '../guards/abuse-case-access.guard';
import { AbuseAppealService } from '../services/abuse-appeal.service';

@Controller('abuse-cases')
@ApiTags(OpenApiTag.ABUSE)
@AllowAuthMethods([AuthMethod.SESSION])
export class AbuseAppealController {
	constructor(private readonly appeals: AbuseAppealService) {}

	@Get(':caseId/appeal')
	@UseGuards(AbuseCaseAccessGuard)
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read'],
		services: ['read'],
	})
	@ApiOperation({
		summary:
			'What happened to a sandbox or service of your organization and whether the decision can be appealed',
		operationId: 'getAbuseAppeal',
	})
	@ApiParam({ name: 'caseId', description: 'Abuse case ID', type: String })
	@ApiContractResponse({ status: HttpStatus.OK, schema: abuseAppealSchema })
	summary(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('caseId', ParseUUIDPipe) caseId: string
	): Promise<AbuseAppealDto> {
		return this.appeals.summary(caseId, context.organizationId);
	}

	@Post(':caseId/appeal')
	@UseGuards(AbuseCaseAccessGuard)
	@ForbidImpersonation()
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['write'],
		services: ['write'],
	})
	@ApiOperation({
		summary:
			'Appeal an abuse decision on a sandbox or service of your organization; a person reviews every appeal',
		operationId: 'appealAbuseDecision',
	})
	@ApiParam({ name: 'caseId', description: 'Abuse case ID', type: String })
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	appeal(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@Body({ schema: appealAbuseDecisionSchema }) appeal: AppealAbuseDecisionDto
	): Promise<void> {
		return this.appeals.appeal(
			caseId,
			context.organizationId,
			context.userId,
			appeal
		);
	}

	@Post(':caseId/resume')
	@UseGuards(AbuseCaseAccessGuard)
	@ForbidImpersonation()
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['write'],
		services: ['write'],
	})
	@ApiOperation({
		summary:
			'Release a workload that automatic detection stopped, after its cause is fixed, so that it can start again',
		operationId: 'resumeAfterAbuse',
	})
	@ApiParam({ name: 'caseId', description: 'Abuse case ID', type: String })
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	resume(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('caseId', ParseUUIDPipe) caseId: string
	): Promise<void> {
		return this.appeals.resume(caseId, context.organizationId);
	}
}
