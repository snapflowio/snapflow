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
	Req,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';
import type { Address, Hash } from 'viem';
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
import { TermsAcceptanceExempt } from '../../legal/decorators/terms-acceptance-exempt.decorator';
import { acceptanceClient } from '../../legal/utils/acceptance-client.util';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import { SuspendedAccess } from '../../organization/decorators/suspended-access.decorator';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import {
	type AutoTopUpDto,
	type AutoTopUpsDto,
	autoTopUpSchema,
	autoTopUpsSchema,
	type UpdateAutoTopUpDto,
	updateAutoTopUpSchema,
} from '../dto/auto-top-up/auto-top-up.dto';
import {
	type EscrowAccountDto,
	type EscrowEventPageDto,
	escrowAccountSchema,
	escrowEventPageSchema,
	type ListEscrowEventsQueryDto,
	listEscrowEventsQuerySchema,
} from '../dto/escrow/escrow.dto';
import {
	type EscrowDepositParamsDto,
	type EscrowDepositStatusDto,
	escrowDepositParamsSchema,
	escrowDepositStatusResponseSchema,
} from '../dto/escrow/escrow-deposit-status.dto';
import {
	type EscrowPendingChangesDto,
	escrowPendingChangesSchema,
} from '../dto/escrow/escrow-pending.dto';
import { evmAddress } from '../dto/fields/evm.field';
import { AutoTopUpService } from '../services/auto-top-up/auto-top-up.service';
import { AutoTopUpConsentService } from '../services/auto-top-up/auto-top-up-consent.service';
import { EscrowAccountService } from '../services/escrow/escrow-account.service';
import { EscrowPendingService } from '../services/escrow/escrow-pending.service';
import { SettlementPartyAccessService } from '../services/settlement-party-access.service';

@Controller('settlement')
@ApiTags(OpenApiTag.SETTLEMENT)
export class EscrowController {
	constructor(
		private readonly accounts: EscrowAccountService,
		private readonly partyAccess: SettlementPartyAccessService,
		private readonly autoTopUpService: AutoTopUpService,
		private readonly autoTopUpConsents: AutoTopUpConsentService,
		private readonly pendingChanges: EscrowPendingService
	) {}

	@Get('escrow/auto-top-ups')
	@SuspendedAccess(
		OrganizationSuspensionKind.CONTRACT_ENDED,
		OrganizationSuspensionKind.PAYMENT_REVIEW
	)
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
	@RefuseSanctionedRegions(
		({ body }: TypedRequest<UpdateAutoTopUpDto>) => body?.paused !== true
	)
	@ApiOperation({
		summary:
			"Turn on or pause the auto top-up that a payer funds for the active organization's team wallet, and set the balance it tops up at. Snapflow only tops up from payers the organization turned on. The limits live only on chain: the payer (the team wallet or an external wallet) sets them with setAutoTopUp(customer, amount, maxRelayFee, minInterval) on the deposit router, with customer the team wallet, and removes them with disableAutoTopUp(customer)",
		operationId: 'updateAutoTopUp',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: autoTopUpSchema })
	@ApiResponse({
		status: HttpStatus.BAD_REQUEST,
		description:
			'auto_top_up_consent_required: turning a payer on needs consent: true',
	})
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
		@Body({ schema: updateAutoTopUpSchema }) input: UpdateAutoTopUpDto,
		@Req() request: Request
	): Promise<AutoTopUpDto> {
		return this.autoTopUpConsents.update(
			authContext,
			payerAddress,
			input,
			acceptanceClient(request)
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
	@SuspendedAccess(
		OrganizationSuspensionKind.CONTRACT_ENDED,
		OrganizationSuspensionKind.PAYMENT_REVIEW,
		OrganizationSuspensionKind.SANCTIONS
	)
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
	@SuspendedAccess(
		OrganizationSuspensionKind.CONTRACT_ENDED,
		OrganizationSuspensionKind.PAYMENT_REVIEW,
		OrganizationSuspensionKind.SANCTIONS
	)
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

	@Get('events')
	@SuspendedAccess(
		OrganizationSuspensionKind.CONTRACT_ENDED,
		OrganizationSuspensionKind.PAYMENT_REVIEW,
		OrganizationSuspensionKind.SANCTIONS
	)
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
