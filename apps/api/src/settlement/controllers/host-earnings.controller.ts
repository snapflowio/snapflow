/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Controller,
	Get,
	HttpCode,
	HttpStatus,
	Post,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { SuspendedAccess } from '../../organization/decorators/suspended-access.decorator';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import {
	type HostDailyEarningsDto,
	type HostDailyEarningsQueryDto,
	hostDailyEarningsQuerySchema,
	hostDailyEarningsSchema,
} from '../dto/payouts/host-daily-earnings.dto';
import {
	type HostEarningsSummaryDto,
	type HostMachineEarningsListDto,
	type HostOffsetPageDto,
	type HostPostingPageDto,
	type HostReductionPageDto,
	type HostWithdrawalPageDto,
	hostEarningsSummarySchema,
	hostMachineEarningsListSchema,
	hostOffsetPageSchema,
	hostPostingPageSchema,
	hostReductionPageSchema,
	hostWithdrawalPageSchema,
	type ListHostEarningsQueryDto,
	type ListHostPostingsQueryDto,
	listHostEarningsQuerySchema,
	listHostPostingsQuerySchema,
} from '../dto/payouts/host-earnings.dto';
import {
	type HostWithdrawalStatusDto,
	hostWithdrawalStatusSchema,
} from '../dto/payouts/host-withdrawal-status.dto';
import { HostEarningsService } from '../services/payouts/host-earnings.service';
import { HostEarningsHistoryService } from '../services/payouts/host-earnings-history.service';
import { HostWithdrawalService } from '../services/payouts/host-withdrawal.service';

@Controller('settlement/host')
@ApiTags(OpenApiTag.SETTLEMENT)
@RequiredOrganizationPermissions({ payouts: ['read'] })
export class HostEarningsController {
	constructor(
		private readonly earnings: HostEarningsService,
		private readonly history: HostEarningsHistoryService,
		private readonly withdrawalRequests: HostWithdrawalService
	) {}

	@Get('earnings')
	@SuspendedAccess(OrganizationSuspensionKind.SANCTIONS)
	@ApiOperation({
		summary:
			"Get the active organization's host earnings: accrued and unposted, held from posting, locked, available, this year's totals and the tax status",
		operationId: 'getHostEarnings',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostEarningsSummarySchema,
	})
	summary(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<HostEarningsSummaryDto> {
		return this.earnings.summary(authContext.organizationId);
	}

	@Get('earnings/daily')
	@ApiOperation({
		summary:
			"Get the earnings posted to the active organization's host keys per UTC day",
		operationId: 'getHostDailyEarnings',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostDailyEarningsSchema,
	})
	daily(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: hostDailyEarningsQuerySchema })
		query: HostDailyEarningsQueryDto
	): Promise<HostDailyEarningsDto> {
		return this.history.daily(authContext.organizationId, query.days);
	}

	@Get('postings')
	@ApiOperation({
		summary:
			"List the earnings postings to the active organization's host keys, newest first, each with the charges it paid",
		operationId: 'listHostPostings',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: hostPostingPageSchema })
	postings(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listHostPostingsQuerySchema })
		query: ListHostPostingsQueryDto
	): Promise<HostPostingPageDto> {
		return this.earnings.postings(authContext.organizationId, query);
	}

	@Get('machines/earnings')
	@ApiOperation({
		summary:
			"Get the total earnings posted for each of the active organization's machines",
		operationId: 'listHostMachineEarnings',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostMachineEarningsListSchema,
	})
	machineEarnings(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<HostMachineEarningsListDto> {
		return this.earnings.machineEarnings(authContext.organizationId);
	}

	@Get('reductions')
	@ApiOperation({
		summary:
			"List the reductions of the active organization's locked earnings, newest first, with their reason and reference",
		operationId: 'listHostReductions',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostReductionPageSchema,
	})
	reductions(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listHostEarningsQuerySchema })
		query: ListHostEarningsQueryDto
	): Promise<HostReductionPageDto> {
		return this.earnings.reductions(authContext.organizationId, query);
	}

	@Get('offsets')
	@ApiOperation({
		summary:
			"List the amounts netted from the active organization's postings because they could not be taken from locked earnings, newest first",
		operationId: 'listHostOffsets',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostOffsetPageSchema,
	})
	offsets(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listHostEarningsQuerySchema })
		query: ListHostEarningsQueryDto
	): Promise<HostOffsetPageDto> {
		return this.earnings.offsets(authContext.organizationId, query);
	}

	@Post('withdrawals')
	@HttpCode(HttpStatus.ACCEPTED)
	@AllowAuthMethods([AuthMethod.SESSION])
	@RequiredOrganizationPermissions({ payouts: ['manage'] })
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary:
			"Pay the active organization's available earnings to its payout wallet now, with Snapflow paying the gas; asking again while a withdrawal is on its way changes nothing",
		operationId: 'withdrawHostEarnings',
	})
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: hostWithdrawalStatusSchema,
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description:
			'No payout wallet, a payout wallet the payouts contract does not pay yet, too little available or payouts held',
	})
	@Audit({
		action: AuditAction.WITHDRAW_EARNINGS,
		targetType: AuditTarget.PAYMENT_WALLET,
		resultMetadata: {
			amountMicroUsd: (result: HostWithdrawalStatusDto) =>
				result.amountMicroUsd,
		},
	})
	withdraw(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<HostWithdrawalStatusDto> {
		return this.withdrawalRequests.request(authContext.organizationId);
	}

	@Get('withdrawals')
	@ApiOperation({
		summary:
			"List the withdrawals of the active organization's host keys, newest first",
		operationId: 'listHostWithdrawals',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostWithdrawalPageSchema,
	})
	withdrawals(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listHostEarningsQuerySchema })
		query: ListHostEarningsQueryDto
	): Promise<HostWithdrawalPageDto> {
		return this.earnings.withdrawals(authContext.organizationId, query);
	}
}
