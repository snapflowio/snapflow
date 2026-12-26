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
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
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
import {
	ABUSE_CASE_ID_PARAM,
	ABUSE_CASE_TARGET,
} from '../constants/admin-abuse-case.constants';
import {
	type AbuseCaseDto,
	type AbuseCaseListQueryDto,
	type AbuseCasePageDto,
	type AdminAbuseCaseDetailDto,
	abuseCaseListQuerySchema,
	abuseCasePageSchema,
	abuseCaseSchema,
	adminAbuseCaseDetailSchema,
	type RecordNcmecReportDto,
	type ReviewAbuseProposalDto,
	recordNcmecReportSchema,
	reviewAbuseProposalSchema,
} from '../dto/abuse-case.dto';
import { AbuseCaseService } from '../services/abuse-case.service';
import { AbuseCaseReviewService } from '../services/abuse-case-review.service';

@Controller('admin/abuse-cases')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminAbuseCaseController {
	constructor(
		private readonly cases: AbuseCaseService,
		private readonly reviews: AbuseCaseReviewService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List sandboxes flagged for abuse, most recently seen first',
		operationId: 'adminListAbuseCases',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: abuseCasePageSchema })
	list(
		@Query({ schema: abuseCaseListQuerySchema }) query: AbuseCaseListQueryDto
	): Promise<AbuseCasePageDto> {
		return this.cases.list(query);
	}

	@Get(':caseId')
	@ApiOperation({
		summary:
			'Read an abuse case with its report categories, repeat infringer count, evidence retention and appeals',
		operationId: 'adminGetAbuseCase',
	})
	@ApiParam(ABUSE_CASE_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminAbuseCaseDetailSchema,
	})
	detail(
		@Param('caseId', ParseUUIDPipe) caseId: string
	): Promise<AdminAbuseCaseDetailDto> {
		return this.reviews.detail(caseId);
	}

	@Post(':caseId/proposal-review')
	@ApiOperation({
		summary:
			'Confirm or reject the step automation proposed for an abuse case, such as suspending the organization',
		operationId: 'adminReviewAbuseProposal',
	})
	@ApiParam(ABUSE_CASE_ID_PARAM)
	@ApiContractResponse({ status: HttpStatus.OK, schema: abuseCaseSchema })
	@Audit({
		action: AuditAction.REVIEW_ABUSE_PROPOSAL,
		...ABUSE_CASE_TARGET,
		requestMetadata: {
			body: (request: TypedRequest<ReviewAbuseProposalDto>) => ({
				...request.body,
			}),
		},
	})
	reviewProposal(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@Body({ schema: reviewAbuseProposalSchema }) review: ReviewAbuseProposalDto
	): Promise<AbuseCaseDto> {
		return this.reviews.reviewProposal(caseId, review, context.userId);
	}

	@Post(':caseId/ncmec-report')
	@ApiOperation({
		summary:
			'Record the NCMEC CyberTipline report of a CSAM case; its evidence is kept until one year after the report',
		operationId: 'adminRecordNcmecReport',
	})
	@ApiParam(ABUSE_CASE_ID_PARAM)
	@ApiContractResponse({ status: HttpStatus.OK, schema: abuseCaseSchema })
	@Audit({ action: AuditAction.RECORD_NCMEC_REPORT, ...ABUSE_CASE_TARGET })
	recordNcmecReport(
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@Body({ schema: recordNcmecReportSchema }) report: RecordNcmecReportDto
	): Promise<AbuseCaseDto> {
		return this.reviews.recordNcmecReport(caseId, report);
	}

	@Post(':caseId/repeat-infringer-termination')
	@ApiOperation({
		summary:
			'Terminate the organization of a case under the repeat infringer policy; it must have enough upheld copyright notices',
		operationId: 'adminTerminateRepeatInfringer',
	})
	@ApiParam(ABUSE_CASE_ID_PARAM)
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.TERMINATE_REPEAT_INFRINGER,
		...ABUSE_CASE_TARGET,
	})
	terminateRepeatInfringer(
		@Param('caseId', ParseUUIDPipe) caseId: string
	): Promise<void> {
		return this.reviews.terminateRepeatInfringer(caseId);
	}

	@Post(':caseId/resolution')
	@ApiOperation({
		summary:
			'Resolve an abuse case: release its throttle and lift the abuse suspension of its organization',
		operationId: 'adminResolveAbuseCase',
	})
	@ApiParam(ABUSE_CASE_ID_PARAM)
	@ApiContractResponse({ status: HttpStatus.OK, schema: abuseCaseSchema })
	@Audit({ action: AuditAction.RESOLVE_ABUSE_CASE, ...ABUSE_CASE_TARGET })
	resolve(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('caseId', ParseUUIDPipe) caseId: string
	): Promise<AbuseCaseDto> {
		return this.cases.resolve(caseId, context.userId);
	}
}
