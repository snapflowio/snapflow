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
	Headers,
	HttpStatus,
	Post,
	Query,
	Res,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Response } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { markIdempotentReplay } from '../../idempotency/utils/idempotency-replay.util';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import { EARNINGS_REDUCTION_ROUTE } from '../constants/earnings.constants';
import {
	type AdminEarningsReductionPageDto,
	type AdminHostKeyListDto,
	adminEarningsReductionPageSchema,
	adminHostKeyListSchema,
	type ListAdminEarningsReductionsQueryDto,
	type ListAdminHostKeysQueryDto,
	listAdminEarningsReductionsQuerySchema,
	listAdminHostKeysQuerySchema,
} from '../dto/earnings/admin-earnings-reduction.dto';
import {
	type CreateEarningsReductionDto,
	createEarningsReductionSchema,
	type EarningsReductionResultDto,
	earningsReductionResultSchema,
} from '../dto/earnings/earnings-reduction.dto';
import { EarningsReductionService } from '../services/earnings/earnings-reduction.service';
import { EarningsReductionDirectoryService } from '../services/earnings/earnings-reduction-directory.service';

@Controller(EARNINGS_REDUCTION_ROUTE.CONTROLLER)
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminEarningsReductionController {
	constructor(
		private readonly reductions: EarningsReductionService,
		private readonly directory: EarningsReductionDirectoryService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Get()
	@ApiOperation({
		summary:
			'List reductions of host earnings, newest first: what was asked, what the chain took from locked earnings and what is netted from later postings',
		operationId: 'adminListEarningsReductions',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminEarningsReductionPageSchema,
	})
	list(
		@Query({ schema: listAdminEarningsReductionsQuerySchema })
		query: ListAdminEarningsReductionsQueryDto
	): Promise<AdminEarningsReductionPageDto> {
		return this.directory.list(query);
	}

	@Get('host-keys')
	@ApiOperation({
		summary:
			"List the host keys of an organization's machines, to choose whose locked earnings a reduction takes",
		operationId: 'adminListOrganizationHostKeys',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminHostKeyListSchema,
	})
	hostKeys(
		@Query({ schema: listAdminHostKeysQuerySchema })
		query: ListAdminHostKeysQueryDto
	): Promise<AdminHostKeyListDto> {
		return this.directory.hostKeys(query.organizationId);
	}

	@Post()
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary:
			"Reduce a host's locked earnings; what locked earnings can not cover is offset against their next postings; a repeat with the same idempotency key returns the first result",
		operationId: 'adminReduceHostEarnings',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: earningsReductionResultSchema,
	})
	@Audit({
		action: AuditAction.REDUCE_EARNINGS,
		targetType: AuditTarget.EARNINGS_REDUCTION,
		targetIdFromResult: (result: EarningsReductionResultDto) =>
			result.reductionId ?? result.offsetId,
		requestMetadata: {
			body: (request: TypedRequest<CreateEarningsReductionDto>) => ({
				hostAddress: request.body?.hostAddress,
				amountMicroUsd: request.body?.amountMicroUsd,
				reason: request.body?.reason,
				chargeIds: request.body?.chargeIds,
				sanctionsCaseId: request.body?.sanctionsCaseId,
				note: request.body?.note,
			}),
		},
	})
	async reduce(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createEarningsReductionSchema })
		input: CreateEarningsReductionDto,
		@Res({ passthrough: true }) response: Response
	): Promise<EarningsReductionResultDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: context.organizationId,
				principal: context.principal,
				method: 'POST',
				routeTemplate: EARNINGS_REDUCTION_ROUTE.CREATE,
				fingerprintInput: input,
			},
			async (manager) => {
				const reduced = await this.reductions.create(
					manager,
					input,
					context.userId
				);
				const id = reduced.reductionId ?? reduced.offsetId;
				return {
					body: reduced,
					status: HttpStatus.CREATED,
					...(id === null
						? {}
						: { resource: { type: AuditTarget.EARNINGS_REDUCTION, id } }),
				};
			}
		);
		markIdempotentReplay(response, result.replayed);
		return result.body;
	}
}
