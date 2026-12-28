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
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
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
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	ABUSE_APPEAL_ID_PARAM,
	ABUSE_CASE_ID_PARAM,
	ABUSE_CASE_TARGET,
} from '../constants/admin-abuse-case.constants';
import {
	type AbuseAppealRecordDto,
	abuseAppealRecordSchema,
	type DecideAbuseAppealDto,
	decideAbuseAppealSchema,
	toAbuseAppealRecordDto,
} from '../dto/abuse-appeal-record.dto';
import { AbuseAppealService } from '../services/abuse-appeal.service';

@Controller('admin/abuse-cases')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminAbuseAppealController {
	constructor(private readonly appeals: AbuseAppealService) {}

	@Post(':caseId/appeals/:appealId/decision')
	@ApiOperation({
		summary:
			'Decide an appeal on an abuse case; the reviewer must not have acted on the case, and a granted appeal resolves it',
		operationId: 'adminDecideAbuseAppeal',
	})
	@ApiParam(ABUSE_CASE_ID_PARAM)
	@ApiParam(ABUSE_APPEAL_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: abuseAppealRecordSchema,
	})
	@Audit({
		action: AuditAction.DECIDE_ABUSE_APPEAL,
		...ABUSE_CASE_TARGET,
		requestMetadata: {
			decision: (request: TypedRequest<DecideAbuseAppealDto>) =>
				request.body.decision,
		},
	})
	async decide(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@Param('appealId', ParseUUIDPipe) appealId: string,
		@Body({ schema: decideAbuseAppealSchema }) decision: DecideAbuseAppealDto
	): Promise<AbuseAppealRecordDto> {
		return toAbuseAppealRecordDto(
			await this.appeals.decide(caseId, appealId, decision, context.userId)
		);
	}
}
