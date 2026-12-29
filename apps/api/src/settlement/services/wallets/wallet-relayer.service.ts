/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import {
	isSafeOperation,
	relayedSafeTransaction,
} from '@snapflow/contracts/safe';
import { isChainUnreachable } from '../../../common/utils/error/chain-unreachable.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	SPONSORED_WALLET_FEE_MICRO_USD,
	WALLET_RELAYER,
} from '../../constants/team-wallet.constants';
import { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import { TeamWalletOwner } from '../../entities/wallets/team-wallet-owner.entity';
import { WalletTransaction } from '../../entities/wallets/wallet-transaction.entity';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { TeamWalletOwnerStatus } from '../../enums/wallets/team-wallet-owner-status.enum';
import { WalletTransactionStatus } from '../../enums/wallets/wallet-transaction-status.enum';
import { nextQueuedWalletTransactions } from '../../queries/wallets/queued-wallet-transactions.query';
import {
	failQueued,
	relayEach,
} from '../../utils/operator/operator-queue.util';
import { transactionSigner } from '../../utils/wallets/wallet-relay-call.util';
import { OperatorTransactionService } from '../operator/operator-transaction.service';
import {
	SafeWalletChainService,
	type SafeWalletState,
} from './safe-wallet-chain.service';
import { TeamWalletCustodyCheckService } from './team-wallet-custody-check.service';
import { WalletFeeService } from './wallet-fee.service';
import {
	sponsoredActivation,
	WalletTransactionService,
} from './wallet-transaction.service';
import { WalletTransactionOutcomeService } from './wallet-transaction-outcome.service';

@Injectable()
export class WalletRelayerService {
	private readonly logger = new Logger(WalletRelayerService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly chain: SafeWalletChainService,
		private readonly transactions: WalletTransactionService,
		private readonly fees: WalletFeeService,
		private readonly operatorTransactions: OperatorTransactionService,
		private readonly outcomes: WalletTransactionOutcomeService,
		private readonly custody: TeamWalletCustodyCheckService
	) {}

	async relayQueued(): Promise<void> {
		const queued = await nextQueuedWalletTransactions(
			this.entityManager.fork(),
			WALLET_RELAYER.BATCH_SIZE
		);
		await relayEach(queued, this.logger, {
			relay: ({ id }) => this.relay(id),
			fail: (transaction, reason) => this.fail(transaction, reason),
			retried: (transaction) => this.retried(transaction),
		});
	}

	private async retried(
		transaction: Pick<WalletTransaction, 'id'>
	): Promise<void> {
		const attempts = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const current = await manager.findOne(
					WalletTransaction,
					{ id: transaction.id, status: WalletTransactionStatus.QUEUED },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!current) return null;
				current.relayAttempts += 1;
				current.relayAttemptedAt = await databaseNow(manager);
				return current.relayAttempts;
			});
		if (attempts === null || attempts < WALLET_RELAYER.MAXIMUM_ATTEMPTS) {
			return;
		}
		await this.fail(
			transaction,
			`it could not be relayed in ${attempts} attempts`
		);
	}

	private async relay(walletTransactionId: string): Promise<void> {
		const manager = this.entityManager.fork();
		const transaction = await manager.findOneOrFail(WalletTransaction, {
			id: walletTransactionId,
		});
		const wallet = await manager.findOneOrFail(TeamWallet, {
			id: transaction.teamWalletId,
		});
		const custodyFailure = await this.custody.verify(wallet);
		if (custodyFailure !== null) return this.fail(transaction, custodyFailure);
		const { operation } = transaction;
		if (!isSafeOperation(operation)) {
			return this.fail(transaction, 'unknown Safe operation');
		}
		const signer = transactionSigner(transaction);
		const signing = await manager.count(TeamWalletOwner, {
			teamWalletId: wallet.id,
			signerAddress: signer.address,
			status: TeamWalletOwnerStatus.ACTIVE,
		});
		if (signing === 0) {
			return this.fail(
				transaction,
				'the key that signed it is no longer an active team wallet key'
			);
		}
		const state = await this.chain.state(
			wallet.safeAddress,
			wallet.initialOwnerAddress,
			signer.address
		);
		const call = {
			to: transaction.to,
			value: 0n,
			data: transaction.data,
			operation,
		};
		const sponsored =
			transaction.feeMicroUsd === SPONSORED_WALLET_FEE_MICRO_USD;
		if (
			sponsored &&
			!sponsoredActivation(state, []) &&
			!this.fees.movesNoFunds(call) &&
			!(await this.transactions.sponsoredRecovery(
				manager,
				wallet,
				call,
				transaction.recoveryOwnerAddress,
				transaction.id
			))
		) {
			return this.fail(
				transaction,
				'Snapflow pays the network fee only for the activation, the first recovery owner and transactions that move no USDC; prepare it again'
			);
		}
		const refusal = await this.transactions.refusal({
			wallet,
			submitter: signer.address,
			call,
			owners: state.owners,
			sponsored,
		});
		if (refusal) return this.fail(transaction, refusal.message);
		const nonce = BigInt(transaction.safeNonce);
		if (nonce !== state.nonce) {
			return this.fail(
				transaction,
				`the Safe is at nonce ${state.nonce}, not ${nonce}`
			);
		}
		const relay = await this.transactions.relayCall({
			wallet,
			signer,
			transaction: relayedSafeTransaction(call, nonce),
			signatures: transaction.signatures,
			state,
			sponsored,
		});
		const repayment = await this.fees.repayment(wallet, call, relay, sponsored);
		if (repayment.refusal) {
			return this.fail(transaction, repayment.refusal.message);
		}
		await this.operatorTransactions.send(
			SettlementTransactionKind.WALLET_TRANSACTION,
			{ ...relay, gas: repayment.gasLimit },
			{ walletTransactionId: transaction.id },
			async (manager, hash) => {
				const current = await manager.findOneOrFail(
					WalletTransaction,
					{ id: transaction.id, status: WalletTransactionStatus.QUEUED },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				manager.assign(current, {
					status: WalletTransactionStatus.SENT,
					transactionHash: hash,
					error: null,
				});
			}
		);
	}

	private async fail(
		transaction: Pick<WalletTransaction, 'id'>,
		reason: string
	): Promise<void> {
		const walletState = await this.readableWalletState(transaction.id);
		await failQueued(
			this.entityManager,
			this.logger,
			{
				fail: (manager, id, failure) =>
					this.outcomes.fail(manager, id, failure, walletState),
			},
			{
				id: transaction.id,
				description: `Wallet transaction ${transaction.id}`,
				reason,
			}
		);
	}

	private async readableWalletState(
		walletTransactionId: string
	): Promise<SafeWalletState | null> {
		try {
			return await this.outcomes.walletState(walletTransactionId);
		} catch (error) {
			if (isChainUnreachable(error)) throw error;
			this.logger.warn(
				`Wallet transaction ${walletTransactionId} fails without a wallet state refresh; the Safe state is unreadable: ${errorMessage(error)}`
			);
			return null;
		}
	}
}
