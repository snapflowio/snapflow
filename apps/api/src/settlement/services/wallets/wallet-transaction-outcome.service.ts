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
import { Injectable } from '@nestjs/common';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import { TeamWalletOwner } from '../../entities/wallets/team-wallet-owner.entity';
import { WalletTransaction } from '../../entities/wallets/wallet-transaction.entity';
import { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';
import { RecoveryStatus } from '../../enums/wallets/recovery-status.enum';
import { WalletTransactionStatus } from '../../enums/wallets/wallet-transaction-status.enum';
import {
	type RecoveryOwner,
	recoveryFromOwners,
} from '../../utils/wallets/wallet-recovery.util';
import {
	SafeWalletChainService,
	type SafeWalletState,
} from './safe-wallet-chain.service';
import { TeamWalletService } from './team-wallet.service';

const WALLET_RELAY_DROPPED = 'dropped; relaying again';

const NO_FEE_PAID = '0';

@Injectable()
export class WalletTransactionOutcomeService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly chain: SafeWalletChainService,
		private readonly teamWallets: TeamWalletService
	) {}

	async walletState(walletTransactionId: string): Promise<SafeWalletState> {
		const manager = this.entityManager.fork();
		const { teamWalletId, signerAddress } = await manager.findOneOrFail(
			WalletTransaction,
			{ id: walletTransactionId },
			{ fields: ['teamWalletId', 'signerAddress'] }
		);
		const wallet = await manager.findOneOrFail(
			TeamWallet,
			{ id: teamWalletId },
			{ fields: ['safeAddress', 'initialOwnerAddress'] }
		);
		return this.chain.state(
			wallet.safeAddress,
			wallet.initialOwnerAddress,
			signerAddress
		);
	}

	async settle(
		manager: EntityManager,
		settlement: SettlementTransaction,
		walletState: SafeWalletState | null
	): Promise<void> {
		if (!settlement.walletTransactionId || walletState === null) return;
		const transaction = await manager.findOneOrFail(
			WalletTransaction,
			{ id: settlement.walletTransactionId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (
			transaction.status !== WalletTransactionStatus.SENT ||
			transaction.transactionHash !== settlement.transactionHash
		) {
			return;
		}
		switch (settlement.status) {
			case SettlementTransactionStatus.SUCCEEDED:
				transaction.feePaidMicroUsd = transaction.feeMicroUsd;
				return this.conclude(
					manager,
					transaction,
					{ status: WalletTransactionStatus.SUCCEEDED, error: null },
					walletState
				);
			case SettlementTransactionStatus.DROPPED:
				manager.assign(transaction, {
					status: WalletTransactionStatus.QUEUED,
					transactionHash: null,
					error: WALLET_RELAY_DROPPED,
				});
				return;
			default:
				transaction.feePaidMicroUsd = NO_FEE_PAID;
				return this.conclude(
					manager,
					transaction,
					{ status: WalletTransactionStatus.FAILED, error: settlement.status },
					walletState
				);
		}
	}

	async reopen(
		manager: EntityManager,
		settlement: SettlementTransaction
	): Promise<void> {
		if (!settlement.walletTransactionId) return;
		const transaction = await manager.findOneOrFail(
			WalletTransaction,
			{ id: settlement.walletTransactionId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (transaction.transactionHash !== settlement.transactionHash) return;
		manager.assign(transaction, {
			status: WalletTransactionStatus.SENT,
			feePaidMicroUsd: null,
			settledAt: null,
			error: null,
		});
	}

	async fail(
		manager: EntityManager,
		walletTransactionId: string,
		reason: string,
		walletState: SafeWalletState | null
	): Promise<void> {
		const transaction = await manager.findOne(
			WalletTransaction,
			{ id: walletTransactionId, status: WalletTransactionStatus.QUEUED },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!transaction) return;
		await this.conclude(
			manager,
			transaction,
			{ status: WalletTransactionStatus.FAILED, error: reason },
			walletState
		);
	}

	private async conclude(
		manager: EntityManager,
		transaction: WalletTransaction,
		outcome: Pick<WalletTransaction, 'status' | 'error'>,
		state: SafeWalletState | null
	): Promise<void> {
		const now = await databaseNow(manager);
		manager.assign(transaction, { ...outcome, settledAt: now });
		if (state !== null) await this.refresh(manager, transaction, now, state);
	}

	private async refresh(
		manager: EntityManager,
		transaction: WalletTransaction,
		now: Date,
		state: SafeWalletState
	): Promise<void> {
		const wallet = await manager.findOneOrFail(
			TeamWallet,
			{ id: transaction.teamWalletId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (state.safeDeployed) {
			wallet.deployedAt ??= now;
			await this.teamWallets.syncOwners(manager, wallet.id, state.owners);
		}
		const memberSigners = (
			await manager.find(
				TeamWalletOwner,
				{ teamWalletId: wallet.id },
				{ fields: ['signerAddress'] }
			)
		).map(({ signerAddress }) => signerAddress);
		const known: RecoveryOwner[] = [];
		if (transaction.recoveryOwnerAddress) {
			known.push({
				address: transaction.recoveryOwnerAddress,
				kind: transaction.recoveryOwnerKind,
			});
		}
		if (wallet.recoveryOwnerAddress) {
			known.push({
				address: wallet.recoveryOwnerAddress,
				kind: wallet.recoveryOwnerKind,
			});
		}
		const recovery = recoveryFromOwners(state.owners, memberSigners, known);
		const stillAdding =
			recovery.recoveryStatus === RecoveryStatus.NONE &&
			(await manager.count(WalletTransaction, {
				teamWalletId: wallet.id,
				id: { $ne: transaction.id },
				recoveryOwnerAddress: { $ne: null },
				status: {
					$in: [WalletTransactionStatus.QUEUED, WalletTransactionStatus.SENT],
				},
			})) > 0;
		if (!stillAdding) manager.assign(wallet, recovery);
	}
}
