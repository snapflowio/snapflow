/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	HttpException,
	HttpStatus,
	Injectable,
	NotFoundException,
	UnprocessableEntityException,
} from '@nestjs/common';
import {
	batchedSafeCall,
	decodeWebAuthnSignature,
	feePaidSafeCall,
	hashSafeTransaction,
	relayedSafeTransaction,
	type SafeCall,
	type SafeTransaction,
	safeCallBatch,
	safeContractSignature,
	type WalletFeePayee,
	walletFeeBatch,
} from '@snapflow/contracts/safe';
import { type Address, getAddress, type Hash, type Hex } from 'viem';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	hasAcceptedTerms,
	type TermsActor,
	termsAcceptanceRequired,
} from '../../../legal/utils/terms-acceptance.util';
import { SettingsService } from '../../../settings/services/settings.service';
import { SANCTIONS_PROPERTY_DESCRIPTION } from '../../constants/sanctions.constants';
import {
	SPONSORED_WALLET_FEE_MICRO_USD,
	TeamWalletErrorCode,
	WALLET_TRANSACTION_LIMITS,
} from '../../constants/team-wallet.constants';
import {
	type PreparedWalletTransactionDto,
	toPreparedWalletTransactionDto,
} from '../../dto/wallets/wallet-transaction.dto';
import { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import type { TeamWalletOwner } from '../../entities/wallets/team-wallet-owner.entity';
import { WalletTransaction } from '../../entities/wallets/wallet-transaction.entity';
import { SanctionsRejectionKind } from '../../enums/sanctions/sanctions-rejection-kind.enum';
import { RecoveryStatus } from '../../enums/wallets/recovery-status.enum';
import { WalletTransactionStatus } from '../../enums/wallets/wallet-transaction-status.enum';
import { hasOpenSanctionsCase } from '../../queries/sanctions/open-sanctions-case.query';
import { snapflowControlledAmong } from '../../queries/wallets/snapflow-controlled-addresses.query';
import { sponsoredRecoveryRelayed } from '../../queries/wallets/sponsored-recovery.query';
import { sponsoredUpkeepLeft } from '../../queries/wallets/sponsored-upkeep.query';
import {
	configuredEscrow,
	configuredPayouts,
} from '../../utils/escrow/escrow-identity.util';
import {
	type WalletCallContext,
	type WalletCallRefusal,
	walletCallNewOwners,
	walletCallRefusal,
} from '../../utils/wallets/wallet-call-policy.util';
import { walletCallCounterparties } from '../../utils/wallets/wallet-counterparties.util';
import type { WalletCallTargets } from '../../utils/wallets/wallet-decoded-calls.util';
import { signerNotOwner } from '../../utils/wallets/wallet-error.util';
import { isWalletExitCall } from '../../utils/wallets/wallet-exit-call.util';
import {
	includesAddress,
	isRecoveryOwnerCall,
	type RecoveryOwner,
} from '../../utils/wallets/wallet-recovery.util';
import {
	nextSafeNonce,
	type PasskeySigner,
	type RelayCall,
	transactionSignerColumns,
	walletRelayCall,
	walletSigner,
} from '../../utils/wallets/wallet-relay-call.util';
import { SettlementTermsService } from '../chain/settlement-terms.service';
import { DelegatedSignerService } from '../delegated-signer/delegated-signer.service';
import { SanctionsRejectionService } from '../sanctions/sanctions-rejection.service';
import {
	SafeWalletChainService,
	type SafeWalletState,
} from './safe-wallet-chain.service';
import { SanctionsScreeningService } from './sanctions-screening.service';
import { TeamWalletService } from './team-wallet.service';
import { TeamWalletCustodyCheckService } from './team-wallet-custody-check.service';
import { WalletFeeService } from './wallet-fee.service';

const FEE_INVALID: WalletCallRefusal = {
	code: TeamWalletErrorCode.FEE_INVALID,
	message:
		"The transaction is not a batch ending in its USDC fee to Snapflow's relayer; prepare it again",
};

const OPEN_STATUSES = [
	WalletTransactionStatus.QUEUED,
	WalletTransactionStatus.SENT,
] as const;

interface WalletSubmission {
	call: SafeCall;
	nonce: bigint;
	signature: Hex;
}

export interface WalletRelayCheck {
	wallet: TeamWallet;
	submitter: Address;
	call: SafeCall;
	owners: readonly Address[];
	sponsored: boolean;
}

interface WalletRelayRequest {
	wallet: TeamWallet;
	signer: PasskeySigner;
	transaction: SafeTransaction;
	signatures: Hex;
	state: SafeWalletState;
	sponsored: boolean;
}

type SponsoredWallet = Pick<
	TeamWallet,
	'id' | 'safeAddress' | 'recoveryStatus'
>;

interface SponsoredCall {
	call: SafeCall;
	recovery: RecoveryOwner | null;
}

interface SignedCalls {
	calls: SafeCall;
	feeMicroUsd: bigint;
}

function signedCalls(
	call: SafeCall,
	sponsored: boolean,
	payee: WalletFeePayee
): SignedCalls | null {
	if (sponsored) return { calls: call, feeMicroUsd: 0n };
	const batch = walletFeeBatch(call, payee);
	return batch
		? { calls: batchedSafeCall(batch.calls), feeMicroUsd: batch.feeMicroUsd }
		: null;
}

@Injectable()
export class WalletTransactionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly teamWallets: TeamWalletService,
		private readonly chain: SafeWalletChainService,
		private readonly fees: WalletFeeService,
		private readonly settings: SettingsService,
		private readonly config: TypedConfigService,
		private readonly delegatedSigners: DelegatedSignerService,
		private readonly sanctions: SanctionsScreeningService,
		private readonly rejections: SanctionsRejectionService,
		private readonly terms: SettlementTermsService,
		private readonly custody: TeamWalletCustodyCheckService
	) {}

	async refusal(check: WalletRelayCheck): Promise<WalletCallRefusal | null> {
		const signed = signedCalls(check.call, check.sponsored, this.fees.payee());
		return signed
			? this.callRefusal(
					check.wallet,
					check.submitter,
					signed.calls,
					check.owners
				)
			: FEE_INVALID;
	}

	feePaid(call: SafeCall, feeMicroUsd: bigint): SafeCall {
		return feeMicroUsd === 0n
			? call
			: feePaidSafeCall(safeCallBatch(call), this.fees.payee(), feeMicroUsd);
	}

	private async callRefusal(
		wallet: TeamWallet,
		submitter: Address,
		call: SafeCall,
		owners: readonly Address[]
	): Promise<WalletCallRefusal | null> {
		const sanctioned = await this.sanctionsCaseRefusal(wallet);
		if (sanctioned) return sanctioned;
		const context = await this.callContext(wallet, submitter, call, owners);
		return (
			walletCallRefusal(call, context) ??
			(await this.counterpartyRefusal(wallet.organizationId, call, context))
		);
	}

	private async sanctionsCaseRefusal(
		wallet: TeamWallet
	): Promise<WalletCallRefusal | null> {
		const { organizationId } = wallet;
		if (
			!organizationId ||
			!(await hasOpenSanctionsCase(this.entityManager.fork(), organizationId))
		) {
			return null;
		}
		await this.rejections.record({
			kind: SanctionsRejectionKind.RELAY,
			party: wallet.safeAddress,
			propertyDescription: SANCTIONS_PROPERTY_DESCRIPTION.RELAY,
			organizationId,
		});
		return {
			code: TeamWalletErrorCode.SANCTIONS_CASE_OPEN,
			message:
				'A compliance review is open for this team, so Snapflow will not relay its wallet transactions until it is resolved',
		};
	}

	private async counterpartyRefusal(
		organizationId: string | null,
		call: SafeCall,
		context: WalletCallContext
	): Promise<WalletCallRefusal | null> {
		const { treasury } = await this.terms.governed();
		const counterparties = walletCallCounterparties(call, context, [
			treasury,
			this.terms.collector,
		]);
		for (const counterparty of counterparties) {
			const screening = await this.sanctions.screenAddress(
				counterparty,
				organizationId
			);
			if (screening.strength !== null) {
				await this.rejections.record({
					kind: SanctionsRejectionKind.RELAY,
					party: counterparty,
					propertyDescription: SANCTIONS_PROPERTY_DESCRIPTION.RELAY,
					organizationId,
				});
				return {
					code: TeamWalletErrorCode.COUNTERPARTY_SANCTIONED,
					message: `${counterparty} appears on a sanctions list, so Snapflow will not relay a transaction to it`,
				};
			}
		}
		return null;
	}

	async relayCall({
		wallet,
		signer,
		transaction,
		signatures,
		state,
		sponsored,
	}: WalletRelayRequest): Promise<RelayCall> {
		const signed = signedCalls(transaction, sponsored, this.fees.payee());
		return walletRelayCall({
			safe: wallet.safeAddress,
			wallet,
			transaction,
			signatures,
			undeployedSigners: await this.undeployedSigners(
				wallet,
				signer,
				signed?.calls ?? transaction,
				state
			),
			deploySafe: !state.safeDeployed,
		});
	}

	private async undeployedSigners(
		wallet: TeamWallet,
		signer: PasskeySigner,
		call: SafeCall,
		state: SafeWalletState
	): Promise<PasskeySigner[]> {
		const newOwners = walletCallNewOwners(call, wallet.safeAddress);
		const added =
			newOwners.length === 0
				? []
				: (await this.teamWallets.owners(wallet.id)).filter(
						({ signerAddress }) => includesAddress(newOwners, signerAddress)
					);
		const deployed = await Promise.all(
			added.map(({ signerAddress }) => this.chain.deployed(signerAddress))
		);
		return [
			...(state.signerDeployed ? [] : [signer]),
			...added.filter((_, index) => !deployed[index]).map(walletSigner),
		];
	}

	private async callContext(
		wallet: TeamWallet,
		submitter: Address,
		call: SafeCall,
		owners: readonly Address[]
	): Promise<WalletCallContext> {
		const manager = this.entityManager.fork();
		const [delegated, signers, settings, snapflowControlled] =
			await Promise.all([
				this.delegatedSigners.forCustomer(manager, wallet.safeAddress),
				this.teamWallets.signers(wallet.id),
				this.settings.get(),
				this.snapflowControlled(
					manager,
					walletCallNewOwners(call, wallet.safeAddress)
				),
			]);
		return {
			...this.callTargets(wallet),
			...signers,
			submitter,
			owners,
			delegatedSigner: delegated?.signerAddress ?? null,
			relayer: this.config.get('settlement.relayerAddress'),
			minimumDepositMicroUsd: MicroUsd.fromCents(
				settings.minimumDepositCents
			).toBigInt(),
			snapflowControlled,
		};
	}

	callTargets(wallet: Pick<TeamWallet, 'safeAddress'>): WalletCallTargets {
		return {
			safe: wallet.safeAddress,
			usdc: this.config.get('settlement.usdcAddress'),
			escrow: this.config.get('settlement.escrowAddress'),
			depositRouter: this.config.get('settlement.depositRouterAddress'),
		};
	}

	private assertTermsAllow(
		wallet: TeamWallet,
		call: SafeCall,
		actor: TermsActor
	): void {
		if (
			hasAcceptedTerms(actor) ||
			isWalletExitCall(call, this.callTargets(wallet))
		) {
			return;
		}
		throw termsAcceptanceRequired(actor.credential);
	}

	async controlledBySnapflow(address: Address): Promise<boolean> {
		const controlled = await this.snapflowControlled(
			this.entityManager.fork(),
			[address]
		);
		return controlled.length > 0;
	}

	private async snapflowControlled(
		manager: EntityManager,
		candidates: readonly Address[]
	): Promise<Address[]> {
		const { treasury } = await this.terms.governed();
		return snapflowControlledAmong(
			manager,
			[configuredEscrow(this.config), configuredPayouts(this.config)],
			{
				relayer: this.config.get('settlement.relayerAddress'),
				treasury,
				collector: this.terms.collector,
			},
			candidates
		);
	}

	private async ownerState(
		wallet: TeamWallet,
		owner: TeamWalletOwner
	): Promise<SafeWalletState> {
		const state = await this.chain.state(
			wallet.safeAddress,
			wallet.initialOwnerAddress,
			owner.signerAddress
		);
		if (!includesAddress(state.owners, owner.signerAddress)) {
			throw signerNotOwner(
				state.safeDeployed
					? 'Your key does not own the team wallet yet; a team admin approves it first'
					: 'The team wallet is activated by the key that created it'
			);
		}
		return state;
	}

	async prepare(
		wallet: TeamWallet,
		owner: TeamWalletOwner,
		call: SafeCall,
		actor: TermsActor,
		recovery: RecoveryOwner | null = null
	): Promise<PreparedWalletTransactionDto> {
		this.assertTermsAllow(wallet, call, actor);
		const state = await this.ownerState(wallet, owner);
		const refusal = await this.callRefusal(
			wallet,
			owner.signerAddress,
			call,
			state.owners
		);
		if (refusal) throw new ForbiddenException(refusal);
		const manager = this.entityManager.fork();
		const open = await this.openNonces(manager, wallet.id);
		const nonce = nextSafeNonce(state.nonce, open);
		const { quote, refusal: unpaid } = await this.fees.quote({
			wallet,
			undeployedSigners: await this.undeployedSigners(
				wallet,
				walletSigner(owner),
				call,
				state
			),
			call,
			state,
			nonce,
			sponsored: await this.sponsored(manager, wallet, state, open, {
				call,
				recovery,
			}),
		});
		if (unpaid) throw new UnprocessableEntityException(unpaid);
		const transaction = relayedSafeTransaction(quote.call, nonce);
		return toPreparedWalletTransactionDto(
			wallet.chainId,
			wallet.safeAddress,
			transaction,
			this.safeTxHash(wallet, transaction),
			{ feeMicroUsd: quote.feeMicroUsd, payee: this.fees.payee() }
		);
	}

	async submit(
		wallet: TeamWallet,
		owner: TeamWalletOwner,
		submission: WalletSubmission,
		actor: TermsActor & { userId: string },
		recovery: RecoveryOwner | null = null
	): Promise<WalletTransaction> {
		await this.custody.assertRelayable(wallet);
		const signer = walletSigner(owner);
		const call = { ...submission.call, to: getAddress(submission.call.to) };
		assertSignatureEncoding(submission.signature);
		const state = await this.ownerState(wallet, owner);
		const reader = this.entityManager.fork();
		const sponsored = await this.sponsored(
			reader,
			wallet,
			state,
			await this.openNonces(reader, wallet.id),
			{ call, recovery }
		);
		const signed = signedCalls(call, sponsored, this.fees.payee());
		if (!signed) throw new UnprocessableEntityException(FEE_INVALID);
		this.assertTermsAllow(wallet, signed.calls, actor);
		const transaction = relayedSafeTransaction(call, submission.nonce);
		const safeTxHash = this.safeTxHash(wallet, transaction);
		const refusal = await this.callRefusal(
			wallet,
			signer.address,
			signed.calls,
			state.owners
		);
		if (refusal) throw new ForbiddenException(refusal);
		if (
			!(await this.chain.signatureValid(
				safeTxHash,
				submission.signature,
				signer
			))
		) {
			throw new BadRequestException({
				code: TeamWalletErrorCode.SIGNATURE_INVALID,
				message: 'The passkey signature does not sign this transaction',
			});
		}
		const signatures = safeContractSignature(
			signer.address,
			submission.signature
		);
		const relay = await this.relayCall({
			wallet,
			signer,
			transaction,
			signatures,
			state,
			sponsored,
		});
		const repaymentChecked =
			(await this.openNonces(this.entityManager.fork(), wallet.id)).length ===
			0;
		if (repaymentChecked)
			await this.assertRepaid(wallet, call, relay, sponsored);
		return this.entityManager.fork().transactional(async (manager) => {
			const locked = await manager.findOneOrFail(
				TeamWallet,
				{ id: wallet.id },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			const open = await this.openNonces(manager, wallet.id);
			if (open.length >= WALLET_TRANSACTION_LIMITS.OPEN_MAX) {
				throw new HttpException(
					{
						code: TeamWalletErrorCode.QUEUE_FULL,
						message: `The team wallet has ${open.length} transactions waiting to be relayed; submit more once they landed`,
					},
					HttpStatus.TOO_MANY_REQUESTS
				);
			}
			const expected = nextSafeNonce(state.nonce, open);
			if (
				submission.nonce !== expected ||
				sponsored !==
					(await this.sponsored(manager, locked, state, open, {
						call,
						recovery,
					}))
			) {
				throw new ConflictException({
					code: TeamWalletErrorCode.NONCE_MISMATCH,
					message: `The transaction must carry nonce ${expected}; prepare it again`,
				});
			}
			if (open.length === 0 && !repaymentChecked) {
				await this.assertRepaid(wallet, call, relay, sponsored);
			}
			if (recovery) {
				manager.assign(locked, {
					recoveryStatus: RecoveryStatus.PENDING,
					recoveryOwnerAddress: recovery.address,
					recoveryOwnerKind: recovery.kind,
				});
			}
			return manager.create(WalletTransaction, {
				teamWalletId: wallet.id,
				submittedByUserId: actor.userId,
				...transactionSignerColumns(signer),
				safeNonce: submission.nonce.toString(),
				to: call.to,
				data: call.data,
				operation: call.operation,
				feeMicroUsd: sponsored
					? SPONSORED_WALLET_FEE_MICRO_USD
					: signed.feeMicroUsd.toString(),
				feePaidMicroUsd: null,
				safeTxHash,
				signatures,
				recoveryOwnerKind: recovery?.kind ?? null,
				recoveryOwnerAddress: recovery?.address ?? null,
				status: WalletTransactionStatus.QUEUED,
				transactionHash: null,
				error: null,
				settledAt: null,
			});
		});
	}

	list(teamWalletId: string): Promise<WalletTransaction[]> {
		return this.entityManager.fork().find(
			WalletTransaction,
			{ teamWalletId },
			{
				orderBy: { createdAt: QueryOrder.DESC },
				limit: WALLET_TRANSACTION_LIMITS.LIST_MAX,
			}
		);
	}

	async get(teamWalletId: string, id: string): Promise<WalletTransaction> {
		const transaction = await this.entityManager
			.fork()
			.findOne(WalletTransaction, { id, teamWalletId });
		if (!transaction) {
			throw new NotFoundException({
				code: TeamWalletErrorCode.TRANSACTION_NOT_FOUND,
				message: 'The team wallet has no transaction with this id',
			});
		}
		return transaction;
	}

	private safeTxHash(wallet: TeamWallet, transaction: SafeTransaction): Hash {
		return hashSafeTransaction(wallet.chainId, wallet.safeAddress, transaction);
	}

	private async openNonces(
		manager: EntityManager,
		teamWalletId: string
	): Promise<bigint[]> {
		const open = await manager.find(
			WalletTransaction,
			{ teamWalletId, status: { $in: [...OPEN_STATUSES] } },
			{ fields: ['safeNonce'] }
		);
		return open.map(({ safeNonce }) => BigInt(safeNonce));
	}

	private async sponsored(
		manager: EntityManager,
		wallet: SponsoredWallet,
		state: SafeWalletState,
		open: readonly bigint[],
		{ call, recovery }: SponsoredCall
	): Promise<boolean> {
		if (sponsoredActivation(state, open)) return true;
		if (
			recovery !== null &&
			wallet.recoveryStatus === RecoveryStatus.NONE &&
			(await this.sponsoredRecovery(
				manager,
				wallet,
				call,
				recovery.address,
				null
			))
		) {
			return true;
		}
		return (
			this.fees.movesNoFunds(call) &&
			(await this.fees.cannotPayFee(wallet.safeAddress)) &&
			(await sponsoredUpkeepLeft(manager, wallet.id))
		);
	}

	async sponsoredRecovery(
		manager: EntityManager,
		wallet: Pick<TeamWallet, 'id' | 'safeAddress'>,
		call: SafeCall,
		recoveryOwner: Address | null,
		exceptTransactionId: string | null
	): Promise<boolean> {
		if (
			recoveryOwner === null ||
			!isRecoveryOwnerCall(call, wallet.safeAddress, recoveryOwner)
		) {
			return false;
		}
		return !(await sponsoredRecoveryRelayed(
			manager,
			wallet.id,
			exceptTransactionId
		));
	}

	private async assertRepaid(
		wallet: TeamWallet,
		call: SafeCall,
		relay: RelayCall,
		sponsored: boolean
	): Promise<void> {
		const refusal = await this.fees.refusal(wallet, call, relay, sponsored);
		if (refusal) throw new UnprocessableEntityException(refusal);
	}
}

export function sponsoredActivation(
	state: Pick<SafeWalletState, 'safeDeployed'>,
	openNonces: readonly bigint[]
): boolean {
	return !state.safeDeployed && openNonces.length === 0;
}

function assertSignatureEncoding(signature: Hex): void {
	try {
		decodeWebAuthnSignature(signature);
	} catch {
		throw new BadRequestException({
			code: TeamWalletErrorCode.SIGNATURE_INVALID,
			message:
				'The signature is not an ABI-encoded WebAuthn signature (authenticatorData, clientDataFields, r and s)',
		});
	}
}
