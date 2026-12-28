/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, Get, HttpStatus, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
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
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type CollectionRunPageDto,
	collectionRunPageSchema,
	type EarningsPostingPageDto,
	earningsPostingPageSchema,
	type ListCollectionRunsQueryDto,
	type ListEarningsPostingsQueryDto,
	listCollectionRunsQuerySchema,
	listEarningsPostingsQuerySchema,
	type SettlementMarginDto,
	settlementMarginSchema,
	type WithdrawSettlementMarginDto,
	withdrawSettlementMarginSchema,
} from '../dto/admin/settlement-operations.dto';
import {
	type SafeTransactionBatch,
	safeTransactionBatchSchema,
} from '../dto/safe/safe-transaction-batch.dto';
import { SettlementOperationsService } from '../services/operator/settlement-operations.service';

@Controller('admin/settlement')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminSettlementOperationsController {
	constructor(private readonly operations: SettlementOperationsService) {}

	@Get('collections')
	@ApiOperation({
		summary: 'List collection runs, newest first',
		operationId: 'adminListCollectionRuns',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: collectionRunPageSchema,
	})
	collections(
		@Query({ schema: listCollectionRunsQuerySchema })
		query: ListCollectionRunsQueryDto
	): Promise<CollectionRunPageDto> {
		return this.operations.collections(query);
	}

	@Get('margin')
	@ApiOperation({
		summary:
			'Read the payouts contract margin: free on chain, collected and still owed to hosts, blocked for sanctions cases, owed as VAT, and what may be spent',
		operationId: 'adminGetSettlementMargin',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: settlementMarginSchema,
	})
	margin(): Promise<SettlementMarginDto> {
		return this.operations.margin();
	}

	@Post('margin/withdrawals')
	@ApiOperation({
		summary:
			'Build the treasury Safe batch that withdraws fees from the payouts contract, never more than the withdrawable margin; nothing moves until the Safe executes it',
		operationId: 'adminWithdrawSettlementMargin',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: safeTransactionBatchSchema,
	})
	@Audit({
		action: AuditAction.WITHDRAW_MARGIN,
		targetType: AuditTarget.SETTLEMENT_MARGIN,
		requestMetadata: {
			body: (request: TypedRequest<WithdrawSettlementMarginDto>) => ({
				amountMicroUsd: request.body?.amountMicroUsd,
			}),
		},
	})
	withdrawMargin(
		@Body({ schema: withdrawSettlementMarginSchema })
		input: WithdrawSettlementMarginDto
	): Promise<SafeTransactionBatch> {
		return this.operations.withdrawMargin(input);
	}

	@Get('postings')
	@ApiOperation({
		summary: 'List earnings postings, newest first',
		operationId: 'adminListEarningsPostings',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: earningsPostingPageSchema,
	})
	postings(
		@Query({ schema: listEarningsPostingsQuerySchema })
		query: ListEarningsPostingsQueryDto
	): Promise<EarningsPostingPageDto> {
		return this.operations.postings(query);
	}
}
