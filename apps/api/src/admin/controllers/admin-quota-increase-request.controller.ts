/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	Body,
	Controller,
	Get,
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { isValidUuid } from '../../common/utils/uuid.util';
import {
	type AdminQuotaIncreaseRequestPageDto,
	type ApproveQuotaIncreaseRequestDto,
	adminQuotaIncreaseRequestPageSchema,
	approveQuotaIncreaseRequestSchema,
	type DenyQuotaIncreaseRequestDto,
	denyQuotaIncreaseRequestSchema,
	type ListQuotaIncreaseRequestsQueryDto,
	listQuotaIncreaseRequestsQuerySchema,
	type QuotaIncreaseRequestDto,
	quotaIncreaseRequestSchema,
} from '../../organization/dto/quota-increase-request.dto';
import { OrganizationQuotaIncreaseRequest } from '../../organization/entities/organization-quota-increase-request.entity';
import { OrganizationQuotaIncreaseRequestService } from '../../organization/services/organization-quota-increase-request.service';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';

const REQUEST_ID_PARAM = {
	name: 'requestId',
	description: 'Quota increase request ID',
} as const;

const requestIdOf = (request: Request) => request.params.requestId;

const REQUEST_TARGET = {
	targetType: AuditTarget.ORGANIZATION,
	targetIdFromResult: (result: QuotaIncreaseRequestDto) =>
		result.organizationId,
	organizationIdFromRequest: async (
		request: Request,
		manager: EntityManager
	) => {
		const requestId = requestIdOf(request);
		if (typeof requestId !== 'string' || !isValidUuid(requestId)) return null;
		const found = await manager.findOne(
			OrganizationQuotaIncreaseRequest,
			{ id: requestId },
			{ fields: ['organizationId'] }
		);
		return found?.organizationId ?? null;
	},
} as const;

@Controller('admin/quota-increase-requests')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminQuotaIncreaseRequestController {
	constructor(
		private readonly requests: OrganizationQuotaIncreaseRequestService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List requests for higher organization limits',
		operationId: 'adminListQuotaIncreaseRequests',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminQuotaIncreaseRequestPageSchema,
	})
	list(
		@Query({ schema: listQuotaIncreaseRequestsQuerySchema })
		query: ListQuotaIncreaseRequestsQueryDto
	): Promise<AdminQuotaIncreaseRequestPageDto> {
		return this.requests.list(query);
	}

	@Post(':requestId/approval')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary:
			'Approve a request for higher limits and raise the custom quota of its organization',
		operationId: 'adminApproveQuotaIncreaseRequest',
	})
	@ApiParam(REQUEST_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: quotaIncreaseRequestSchema,
	})
	@Audit({
		action: AuditAction.APPROVE_QUOTA_INCREASE,
		...REQUEST_TARGET,
		requestMetadata: {
			requestId: requestIdOf,
			body: (request: TypedRequest<ApproveQuotaIncreaseRequestDto>) => ({
				...request.body,
			}),
		},
	})
	approve(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('requestId', ParseUUIDPipe) requestId: string,
		@Body({ schema: approveQuotaIncreaseRequestSchema })
		input: ApproveQuotaIncreaseRequestDto
	): Promise<QuotaIncreaseRequestDto> {
		return this.requests.approve(requestId, context.userId, input);
	}

	@Post(':requestId/denial')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Deny a request for higher limits with a reason',
		operationId: 'adminDenyQuotaIncreaseRequest',
	})
	@ApiParam(REQUEST_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: quotaIncreaseRequestSchema,
	})
	@Audit({
		action: AuditAction.DENY_QUOTA_INCREASE,
		...REQUEST_TARGET,
		requestMetadata: {
			requestId: requestIdOf,
			body: (request: TypedRequest<DenyQuotaIncreaseRequestDto>) => ({
				...request.body,
			}),
		},
	})
	deny(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('requestId', ParseUUIDPipe) requestId: string,
		@Body({ schema: denyQuotaIncreaseRequestSchema })
		input: DenyQuotaIncreaseRequestDto
	): Promise<QuotaIncreaseRequestDto> {
		return this.requests.deny(requestId, context.userId, input);
	}
}
