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
	Put,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Address, Hash } from 'viem';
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
import { TermsAcceptanceExempt } from '../../legal/decorators/terms-acceptance-exempt.decorator';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type AutoTopUpDto,
	type AutoTopUpsDto,
	autoTopUpSchema,
	autoTopUpsSchema,
	type UpdateAutoTopUpDto,
	updateAutoTopUpSchema,
} from '../dto/auto-top-up.dto';
import {
	type EscrowAccountDto,
	type EscrowEventPageDto,
	escrowAccountSchema,
	escrowEventPageSchema,
	type ListEscrowEventsQueryDto,
	listEscrowEventsQuerySchema,
} from '../dto/escrow.dto';
import {
	type EscrowDepositParamsDto,
	type EscrowDepositStatusDto,
	escrowDepositParamsSchema,
	escrowDepositStatusResponseSchema,
} from '../dto/escrow-deposit-status.dto';
import {
	type EscrowPendingChangesDto,
	escrowPendingChangesSchema,
} from '../dto/escrow-pending.dto';
import { evmAddress } from '../dto/fields/evm.field';
import {
	type HostDailyEarningsDto,
	type HostDailyEarningsQueryDto,
	hostDailyEarningsQuerySchema,
	hostDailyEarningsSchema,
} from '../dto/host-daily-earnings.dto';
import {
	type HostEscrowBalanceDto,
	hostEscrowBalanceSchema,
} from '../dto/host-earnings.dto';
import {
	type HostPayoutPageDto,
	hostPayoutPageSchema,
	type ListHostPayoutsQueryDto,
	listHostPayoutsQuerySchema,
} from '../dto/host-payout.dto';
import { AutoTopUpService } from '../services/auto-top-up/auto-top-up.service';
import { EscrowAccountService } from '../services/escrow/escrow-account.service';
import { EscrowPendingService } from '../services/escrow/escrow-pending.service';
import { HostEarningsService } from '../services/payouts/host-earnings.service';
import { HostEarningsHistoryService } from '../services/payouts/host-earnings-history.service';
import { HostPayoutHistoryService } from '../services/payouts/host-payout-history.service';
import { SettlementPartyAccessService } from '../services/settlement-party-access.service';

@Controller('settlement')
@ApiTags(OpenApiTag.SETTLEMENT)
export class EscrowController {
	constructor(
		private readonly accounts: EscrowAccountService,
		private readonly hostEarnings: HostEarningsService,
		private readonly partyAccess: SettlementPartyAccessService,
		private readonly autoTopUpService: AutoTopUpService,
		private readonly pendingChanges: EscrowPendingService,
		private readonly payoutHistory: HostPayoutHistoryService,
		private readonly earningsHistory: HostEarningsHistoryService
	) {}

	@Get('escrow/auto-top-ups')
	@ApiOperation({
		summary:
			"List the auto top-ups of the active organization's team wallet, one per payer: the limits each payer set for the team wallet on the active deposit router, their status and the last attempt",
		operationId: 'listAutoTopUps',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: autoTopUpsSchema })
	@RequiredOrganizationPermissions({ billing: ['read'] })
	autoTopUps(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<AutoTopUpsDto> {
		return this.autoTopUpService.list(authContext.organizationId);
	}

	@Put('escrow/auto-top-ups/:payerAddress')
	@TermsAcceptanceExempt(
		({ body }: TypedRequest<UpdateAutoTopUpDto>) => body?.paused === true
	)
	@ApiOperation({
		summary:
			"Turn on or pause the auto top-up that a payer funds for the active organization's team wallet. Snapflow only tops up from payers the organization turned on. The terms live only on chain: the payer (the team wallet or an external wallet) sets them with setAutoTopUp(customer, amount, threshold, maxRelayFee, minInterval) on the deposit router, with customer the team wallet, and removes them with disableAutoTopUp(customer)",
		operationId: 'updateAutoTopUp',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: autoTopUpSchema })
	@RequiredOrganizationPermissions({ billing: ['manage'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.BILLING,
		requestMetadata: {
			params: (req) => ({ payerAddress: req.params.payerAddress }),
		},
	})
	@AllowAuthMethods([AuthMethod.SESSION])
	updateAutoTopUp(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('payerAddress', { schema: evmAddress }) payerAddress: Address,
		@Body({ schema: updateAutoTopUpSchema }) input: UpdateAutoTopUpDto
	): Promise<AutoTopUpDto> {
		return this.autoTopUpService.update(
			authContext.organizationId,
			payerAddress,
			authContext.userId,
			input
		);
	}

	@Get('escrow/deposits/:transactionHash')
	@ApiOperation({
		summary:
			"Get how far a deposit for the active organization's team wallet has come: confirming on chain, finalizing in the index, or credited to the balance",
		operationId: 'getEscrowDepositStatus',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: escrowDepositStatusResponseSchema,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	depositStatus(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param({ schema: escrowDepositParamsSchema })
		params: EscrowDepositParamsDto
	): Promise<EscrowDepositStatusDto> {
		return this.pendingChanges.depositStatus(
			authContext.organizationId,
			params.transactionHash as Hash
		);
	}

	@Get('escrow')
	@ApiOperation({
		summary: "Get the escrow account of the active organization's team wallet",
		operationId: 'getEscrowAccount',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: escrowAccountSchema })
	@RequiredOrganizationPermissions({ billing: ['read'] })
	account(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<EscrowAccountDto> {
		return this.accounts.account(authContext.organizationId);
	}

	@Get('escrow/pending')
	@ApiOperation({
		summary:
			"List the deposits and withdrawal changes of the active organization's team wallet that are on chain and not in its balance yet",
		operationId: 'getEscrowPendingChanges',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: escrowPendingChangesSchema,
	})
	@RequiredOrganizationPermissions({ billing: ['read'] })
	pending(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<EscrowPendingChangesDto> {
		return this.pendingChanges.changes(authContext.organizationId);
	}

	@Get('host/payouts')
	@ApiOperation({
		summary:
			"List the payouts of the active organization's machines, newest first, each with the claims it paid out",
		operationId: 'listHostPayouts',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: hostPayoutPageSchema })
	@RequiredOrganizationPermissions({ payouts: ['read'] })
	hostPayouts(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listHostPayoutsQuerySchema })
		query: ListHostPayoutsQueryDto
	): Promise<HostPayoutPageDto> {
		return this.payoutHistory.list(authContext.organizationId, query);
	}

	@Get('host')
	@ApiOperation({
		summary:
			"Get the active organization's escrow earnings, summed over its machines' host keys and listed per key",
		operationId: 'getHostEscrowBalance',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostEscrowBalanceSchema,
	})
	@RequiredOrganizationPermissions({ payouts: ['read'] })
	hostBalance(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<HostEscrowBalanceDto> {
		return this.hostEarnings.forOrganization(authContext.organizationId);
	}

	@Get('host/earnings/daily')
	@ApiOperation({
		summary:
			"Get the host share of usage on the active organization's machines per UTC day",
		operationId: 'getHostDailyEarnings',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostDailyEarningsSchema,
	})
	@RequiredOrganizationPermissions({ payouts: ['read'] })
	hostDailyEarnings(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: hostDailyEarningsQuerySchema })
		query: HostDailyEarningsQueryDto
	): Promise<HostDailyEarningsDto> {
		return this.earningsHistory.daily(authContext.organizationId, query.days);
	}

	@Get('events')
	@ApiOperation({
		summary:
			'List the escrow events the active organization took part in, newest first',
		operationId: 'listEscrowEvents',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: escrowEventPageSchema })
	@RequiredAnyOrganizationPermissions({
		billing: ['read'],
		payouts: ['read'],
	})
	async events(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listEscrowEventsQuerySchema })
		query: ListEscrowEventsQueryDto
	): Promise<EscrowEventPageDto> {
		return this.accounts.events(
			authContext.organizationId,
			await this.partyAccess.readableParties(authContext, query.role),
			query
		);
	}
}
