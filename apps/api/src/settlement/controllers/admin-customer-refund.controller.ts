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
	Param,
	ParseUUIDPipe,
	Post,
	Query,
	Res,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request, Response } from 'express';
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
import { CUSTOMER_REFUND_ROUTE } from '../constants/earnings.constants';
import {
	type CancelCustomerRefundDto,
	type CreateCustomerRefundDto,
	type CustomerRefundDto,
	type CustomerRefundPageDto,
	cancelCustomerRefundSchema,
	createCustomerRefundSchema,
	customerRefundPageSchema,
	customerRefundSchema,
	type ListCustomerRefundsQueryDto,
	listCustomerRefundsQuerySchema,
} from '../dto/refunds/customer-refund.dto';
import { CustomerRefundService } from '../services/refunds/customer-refund.service';

@Controller(CUSTOMER_REFUND_ROUTE.CONTROLLER)
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminCustomerRefundController {
	constructor(
		private readonly refunds: CustomerRefundService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List customer refunds and credits, newest first',
		operationId: 'adminListCustomerRefunds',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: customerRefundPageSchema,
	})
	list(
		@Query({ schema: listCustomerRefundsQuerySchema })
		query: ListCustomerRefundsQueryDto
	): Promise<CustomerRefundPageDto> {
		return this.refunds.list(query);
	}

	@Post()
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary:
			'Grant a customer refund or credit, taking the host part back from the hosts that supplied the charges; a repeat with the same idempotency key returns the first result',
		operationId: 'adminCreateCustomerRefund',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: customerRefundSchema,
	})
	@Audit({
		action: AuditAction.CREATE_REFUND,
		targetType: AuditTarget.CUSTOMER_REFUND,
		organizationIdFromResult: (result: CustomerRefundDto) =>
			result.organizationId,
		targetIdFromResult: (result: CustomerRefundDto) => result.id,
		requestMetadata: {
			body: (request: TypedRequest<CreateCustomerRefundDto>) => ({
				organizationId: request.body?.organizationId,
				chargeIds: request.body?.chargeIds,
				amountMicroUsd: request.body?.amountMicroUsd,
				reason: request.body?.reason,
				remedy: request.body?.remedy,
			}),
		},
	})
	async create(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createCustomerRefundSchema })
		input: CreateCustomerRefundDto,
		@Res({ passthrough: true }) response: Response
	): Promise<CustomerRefundDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: context.organizationId,
				principal: context.principal,
				method: 'POST',
				routeTemplate: CUSTOMER_REFUND_ROUTE.CREATE,
				fingerprintInput: input,
			},
			async (manager) => {
				const refund = await this.refunds.create(
					manager,
					input,
					context.userId
				);
				return {
					body: refund,
					status: HttpStatus.CREATED,
					resource: { type: AuditTarget.CUSTOMER_REFUND, id: refund.id },
				};
			}
		);
		markIdempotentReplay(response, result.replayed);
		return result.body;
	}

	@Post(':refundId/cancel')
	@ApiOperation({
		summary:
			'Cancel a customer refund the treasury has not paid yet; a refund batch that was proposed on the treasury Safe must be rejected there first',
		operationId: 'adminCancelCustomerRefund',
	})
	@ApiParam({ name: 'refundId', description: 'Customer refund ID' })
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: customerRefundSchema,
	})
	@Audit({
		action: AuditAction.CANCEL,
		targetType: AuditTarget.CUSTOMER_REFUND,
		organizationIdFromResult: (result: CustomerRefundDto) =>
			result.organizationId,
		targetIdFromRequest: (request: Request) => request.params.refundId,
		requestMetadata: {
			body: (request: TypedRequest<CancelCustomerRefundDto>) => ({
				safeNonce: request.body?.safeNonce,
			}),
		},
	})
	cancel(
		@Param('refundId', ParseUUIDPipe) refundId: string,
		@Body({ schema: cancelCustomerRefundSchema })
		input: CancelCustomerRefundDto
	): Promise<CustomerRefundDto> {
		return this.refunds.cancel(refundId, input);
	}
}
