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
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { SafeCall } from '@snapflow/contracts/safe';
import { getAddress } from 'viem';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { ForbidImpersonation } from '../../auth/decorators/forbid-impersonation.decorator';
import { OrganizationAccessService } from '../../auth/services/organization-access.service';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import { AccessDeniedException } from '../../common/exceptions/access-denied.exception';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { TermsAcceptanceExempt } from '../../legal/decorators/terms-acceptance-exempt.decorator';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { ContractEndedAccess } from '../../organization/decorators/contract-ended-access.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { SuspendedAccess } from '../../organization/decorators/suspended-access.decorator';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import { TEAM_WALLET_OWNER_PERMISSION } from '../constants/team-wallet.constants';
import {
	type SiweNonceDto,
	siweNonceSchema,
} from '../dto/wallets/payment-wallet.dto';
import {
	type PrepareOwnerChangeDto,
	prepareOwnerChangeSchema,
	type RecoveryOwnerDto,
	type RequestTeamWalletOwnerDto,
	recoveryOwnerSchema,
	requestTeamWalletOwnerSchema,
	type SubmitRecoveryOwnerDto,
	submitRecoveryOwnerSchema,
	type TeamWalletDto,
	type TeamWalletOwnerDto,
	teamWalletOwnerSchema,
	teamWalletSchema,
	toTeamWalletDto,
	toTeamWalletOwnerDto,
} from '../dto/wallets/team-wallet.dto';
import {
	type PreparedWalletTransactionDto,
	preparedWalletTransactionSchema,
	type SubmitWalletTransactionDto,
	submitWalletTransactionSchema,
	toWalletTransactionDto,
	type WalletCallDto,
	type WalletTransactionDto,
	walletCallSchema,
	walletTransactionSchema,
} from '../dto/wallets/wallet-transaction.dto';
import type { TeamWallet } from '../entities/wallets/team-wallet.entity';
import { SiweLinkService } from '../services/wallets/siwe-link.service';
import { TeamWalletService } from '../services/wallets/team-wallet.service';
import { WalletRecoveryService } from '../services/wallets/wallet-recovery.service';
import { WalletTransactionService } from '../services/wallets/wallet-transaction.service';
import { walletCallChangesOwners } from '../utils/wallets/wallet-call-policy.util';

@Controller('team-wallet')
@ApiTags(OpenApiTag.TEAM_WALLET)
@AllowAuthMethods([AuthMethod.SESSION])
export class TeamWalletController {
	constructor(
		private readonly wallets: TeamWalletService,
		private readonly transactions: WalletTransactionService,
		private readonly recovery: WalletRecoveryService,
		private readonly siwe: SiweLinkService,
		private readonly organizationAccess: OrganizationAccessService
	) {}

	@Get()
	@SuspendedAccess(
		OrganizationSuspensionKind.CONTRACT_ENDED,
		OrganizationSuspensionKind.PAYMENT_REVIEW
	)
	@ApiOperation({
		summary: "Get the team's passkey wallet and the keys of its members",
		operationId: 'getTeamWallet',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: teamWalletSchema,
	})
	@ApiResponse({
		status: HttpStatus.NOT_FOUND,
		description:
			'The team has no wallet yet (code team_wallet_not_found); create it with createTeamWallet',
	})
	async get(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<TeamWalletDto> {
		return this.describe(
			await this.wallets.findOrFail(authContext.organizationId),
			authContext
		);
	}

	@Post()
	@ForbidImpersonation()
	@RefuseSanctionedRegions()
	@RequiredOrganizationPermissions({ billing: ['manage'] })
	@ApiOperation({
		summary:
			"Create the team's passkey wallet unless it exists: derive the Safe your first P-256 passkey owns; it deploys with its first transaction, which Snapflow sponsors",
		operationId: 'createTeamWallet',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: teamWalletSchema,
	})
	async create(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<TeamWalletDto> {
		return this.describe(
			await this.wallets.ensure(authContext.organizationId, authContext.userId),
			authContext
		);
	}

	@Post('owners')
	@ForbidImpersonation()
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary:
			'Request a key on the team wallet for one of your P-256 passkeys; a team admin approves it by adding it to the Safe',
		operationId: 'requestTeamWalletOwner',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: teamWalletOwnerSchema,
	})
	async requestOwner(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: requestTeamWalletOwnerSchema })
		input: RequestTeamWalletOwnerDto
	): Promise<TeamWalletOwnerDto> {
		return toTeamWalletOwnerDto(
			await this.wallets.requestOwner(
				authContext.organizationId,
				authContext.userId,
				input.passkeyId
			),
			authContext.userId
		);
	}

	@Post('owners/:ownerId/prepare')
	@ForbidImpersonation()
	@TermsAcceptanceExempt()
	@RefuseSanctionedRegions()
	@RequiredOrganizationPermissions(TEAM_WALLET_OWNER_PERMISSION)
	@ApiOperation({
		summary:
			'Quote and prepare the owner change a key awaits, for your key to sign: addOwnerWithThreshold for a requested key, removeOwner for a key of a member who left or a key being revoked. Relay it with submitTeamWalletTransaction',
		operationId: 'prepareTeamWalletOwnerChange',
	})
	@ApiParam({ name: 'ownerId', format: 'uuid' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: preparedWalletTransactionSchema,
	})
	async prepareOwnerChange(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('ownerId', ParseUUIDPipe) ownerId: string,
		@Body({ schema: prepareOwnerChangeSchema }) input: PrepareOwnerChangeDto
	): Promise<PreparedWalletTransactionDto> {
		const wallet = await this.wallets.findOrFail(authContext.organizationId);
		return this.transactions.prepare(
			wallet,
			await this.wallets.memberOwner(
				wallet,
				authContext.userId,
				input.signingPasskeyId
			),
			await this.wallets.ownerChangeCall(wallet, ownerId),
			authContext
		);
	}

	@Post('transactions/prepare')
	@ForbidImpersonation()
	@TermsAcceptanceExempt()
	@RefuseSanctionedRegions()
	@RequiredOrganizationPermissions({ billing: ['manage'] })
	@ContractEndedAccess()
	@ApiOperation({
		summary:
			'Quote and prepare a team wallet transaction for your key to sign: a MultiSendCallOnly batch of the call followed by its exact USDC fee to the relayer, the nonce and the safeTxHash challenge. Snapflow pays for the activation transaction that deploys the Safe, the first recovery owner and, while the wallet cannot pay, a few transactions a month that move no USDC; those carry no fee. Refused when the call fails or the wallet cannot cover it and the fee',
		operationId: 'prepareTeamWalletTransaction',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: preparedWalletTransactionSchema,
	})
	async prepare(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: walletCallSchema }) input: WalletCallDto
	): Promise<PreparedWalletTransactionDto> {
		const wallet = await this.wallets.findOrFail(authContext.organizationId);
		const call: SafeCall = {
			to: getAddress(input.to),
			value: 0n,
			data: input.data,
			operation: input.operation,
		};
		await this.assertMayChangeOwners(authContext, wallet, call);
		return this.transactions.prepare(
			wallet,
			await this.wallets.memberOwner(
				wallet,
				authContext.userId,
				input.signingPasskeyId
			),
			call,
			authContext
		);
	}

	@Post('transactions')
	@ForbidImpersonation()
	@TermsAcceptanceExempt()
	@RefuseSanctionedRegions()
	@RequiredOrganizationPermissions({ billing: ['manage'] })
	@ContractEndedAccess()
	@ApiOperation({
		summary:
			'Relay a passkey-signed team wallet transaction exactly as it was prepared; Snapflow deploys the Safe with the activation transaction, and batches that carry a USDC fee pay it only when they succeed',
		operationId: 'submitTeamWalletTransaction',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: walletTransactionSchema,
	})
	async submit(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: submitWalletTransactionSchema })
		input: SubmitWalletTransactionDto
	): Promise<WalletTransactionDto> {
		const wallet = await this.wallets.findOrFail(authContext.organizationId);
		const call: SafeCall = {
			to: getAddress(input.to),
			value: 0n,
			data: input.data,
			operation: input.operation,
		};
		await this.assertMayChangeOwners(authContext, wallet, call);
		return toWalletTransactionDto(
			await this.transactions.submit(
				wallet,
				await this.wallets.memberOwner(
					wallet,
					authContext.userId,
					input.signingPasskeyId
				),
				{
					call,
					nonce: BigInt(input.nonce),
					signature: input.signature,
				},
				authContext
			)
		);
	}

	@Get('transactions')
	@RequiredOrganizationPermissions({ billing: ['read'] })
	@SuspendedAccess(
		OrganizationSuspensionKind.CONTRACT_ENDED,
		OrganizationSuspensionKind.PAYMENT_REVIEW
	)
	@ApiOperation({
		summary: "List the team wallet's relayed transactions, newest first",
		operationId: 'listTeamWalletTransactions',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: walletTransactionSchema,
		isArray: true,
	})
	async list(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<WalletTransactionDto[]> {
		const wallet = await this.wallets.findOrFail(authContext.organizationId);
		return (await this.transactions.list(wallet.id)).map(
			toWalletTransactionDto
		);
	}

	@Get('transactions/:transactionId')
	@RequiredOrganizationPermissions({ billing: ['read'] })
	@SuspendedAccess(
		OrganizationSuspensionKind.CONTRACT_ENDED,
		OrganizationSuspensionKind.PAYMENT_REVIEW
	)
	@ApiOperation({
		summary: 'Get one relayed team wallet transaction',
		operationId: 'getTeamWalletTransaction',
	})
	@ApiParam({ name: 'transactionId', format: 'uuid' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: walletTransactionSchema,
	})
	async getTransaction(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('transactionId', ParseUUIDPipe) transactionId: string
	): Promise<WalletTransactionDto> {
		const wallet = await this.wallets.findOrFail(authContext.organizationId);
		return toWalletTransactionDto(
			await this.transactions.get(wallet.id, transactionId)
		);
	}

	@Post('recovery-owner/siwe-nonce')
	@ForbidImpersonation()
	@TermsAcceptanceExempt()
	@RefuseSanctionedRegions()
	@RequiredOrganizationPermissions(TEAM_WALLET_OWNER_PERMISSION)
	@ApiOperation({
		summary:
			'Issue a nonce and the fields of the Sign-In With Ethereum message an existing wallet signs to become the recovery owner of the team wallet',
		operationId: 'createRecoveryOwnerSiweNonce',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: siweNonceSchema,
	})
	async createRecoveryOwnerSiweNonce(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<SiweNonceDto> {
		const wallet = await this.wallets.findOrFail(authContext.organizationId);
		return this.siwe.issueRecoveryOwnerNonce(wallet.id);
	}

	@Post('recovery-owner/prepare')
	@ForbidImpersonation()
	@TermsAcceptanceExempt()
	@RefuseSanctionedRegions()
	@RequiredOrganizationPermissions(TEAM_WALLET_OWNER_PERMISSION)
	@ApiOperation({
		summary:
			'Quote and prepare addOwnerWithThreshold(owner, 1) adding the recovery owner of the team wallet, for your key to sign. Snapflow sponsors the first recovery owner of each team wallet, so it carries no fee',
		operationId: 'prepareRecoveryOwner',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: preparedWalletTransactionSchema,
	})
	async prepareRecoveryOwner(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: recoveryOwnerSchema }) input: RecoveryOwnerDto
	): Promise<PreparedWalletTransactionDto> {
		const wallet = await this.wallets.findOrFail(authContext.organizationId);
		return this.recovery.prepare(
			wallet,
			await this.wallets.memberOwner(
				wallet,
				authContext.userId,
				input.signingPasskeyId
			),
			input,
			authContext
		);
	}

	@Post('recovery-owner')
	@ForbidImpersonation()
	@TermsAcceptanceExempt()
	@RefuseSanctionedRegions()
	@RequiredOrganizationPermissions(TEAM_WALLET_OWNER_PERMISSION)
	@ApiOperation({
		summary:
			'Relay the passkey-signed transaction adding the recovery owner of the team wallet; outgoing USDC transfers unlock once it is mined',
		operationId: 'addRecoveryOwner',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: walletTransactionSchema,
	})
	async addRecoveryOwner(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: submitRecoveryOwnerSchema })
		input: SubmitRecoveryOwnerDto
	): Promise<WalletTransactionDto> {
		const wallet = await this.wallets.findOrFail(authContext.organizationId);
		return toWalletTransactionDto(
			await this.recovery.submit(
				wallet,
				await this.wallets.memberOwner(
					wallet,
					authContext.userId,
					input.signingPasskeyId
				),
				input,
				authContext
			)
		);
	}

	private async describe(
		wallet: TeamWallet,
		authContext: OrganizationAuthContext
	): Promise<TeamWalletDto> {
		return toTeamWalletDto(
			wallet,
			await this.wallets.owners(wallet.id),
			authContext.userId
		);
	}

	private async assertMayChangeOwners(
		authContext: OrganizationAuthContext,
		wallet: TeamWallet,
		call: SafeCall
	): Promise<void> {
		if (!walletCallChangesOwners(call, wallet.safeAddress)) return;
		const granted = await this.organizationAccess.grantedToContext(
			authContext,
			[{ resource: 'member', action: 'update' }]
		);
		if (granted.length === 0) throw new AccessDeniedException();
	}
}
