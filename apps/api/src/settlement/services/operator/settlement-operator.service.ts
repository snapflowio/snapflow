/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { isChainUnreachable } from '../../../common/utils/error/chain-unreachable.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { SETTLEMENT_OPERATOR } from '../../constants/settlement.constants';
import { AutoTopUpKeeperService } from '../auto-top-up/auto-top-up-keeper.service';
import { CollectionService } from '../collection/collection.service';
import { EarningsPostingService } from '../earnings/earnings-posting.service';
import { EarningsReductionRelayerService } from '../earnings/earnings-reduction-relayer.service';
import { HostAutoWithdrawService } from '../earnings/host-auto-withdraw.service';
import { EscrowCircuitBreakerService } from '../escrow/escrow-circuit-breaker.service';
import { PayoutRegistrationRelayerService } from '../payouts/payout-registration-relayer.service';
import { SupplierAccountRefreshService } from '../payouts/supplier-account-refresh.service';
import { CustomerRefundPaymentService } from '../refunds/customer-refund-payment.service';
import { SanctionsDepositDenialService } from '../sanctions/sanctions-deposit-denial.service';
import { WalletRelayerService } from '../wallets/wallet-relayer.service';
import { OperatorTransactionService } from './operator-transaction.service';
import { RelayerHealthService } from './relayer-health.service';

@Injectable()
export class SettlementOperatorService {
	private readonly logger = new Logger(SettlementOperatorService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly locks: RedisLockProvider,
		private readonly transactions: OperatorTransactionService,
		private readonly circuitBreaker: EscrowCircuitBreakerService,
		private readonly walletRelayer: WalletRelayerService,
		private readonly payoutRegistrations: PayoutRegistrationRelayerService,
		private readonly collection: CollectionService,
		private readonly supplierRefresh: SupplierAccountRefreshService,
		private readonly earningsReductions: EarningsReductionRelayerService,
		private readonly earningsPosting: EarningsPostingService,
		private readonly hostAutoWithdraw: HostAutoWithdrawService,
		private readonly refundPayments: CustomerRefundPaymentService,
		private readonly autoTopUps: AutoTopUpKeeperService,
		private readonly relayerHealth: RelayerHealthService,
		private readonly sanctionsDeposits: SanctionsDepositDenialService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async operate(): Promise<void> {
		await this.locks.runExclusive(
			SETTLEMENT_OPERATOR.JOB,
			SETTLEMENT_OPERATOR.LOCK_TTL_SECONDS,
			() => this.run()
		);
	}

	private async run(): Promise<void> {
		const steps: readonly [string, () => Promise<void>][] = [
			['guard escrow solvency', () => this.circuitBreaker.guardDue()],
			['settle transactions', () => this.transactions.settlePending()],
			['deny sanctioned deposits', () => this.sanctionsDeposits.denyDue()],
			['relay wallet transactions', () => this.walletRelayer.relayQueued()],
			[
				'relay payout registrations',
				() => this.payoutRegistrations.relayQueued(),
			],
			['collect signed vouchers', () => this.collection.collectDue()],
			[
				'refresh unlocked earnings',
				() => this.supplierRefresh.refreshMatured(),
			],
			[
				'relay earnings reductions',
				() => this.earningsReductions.relayQueued(),
			],
			['post host earnings', () => this.earningsPosting.postDue()],
			[
				'withdraw requested earnings',
				() => this.hostAutoWithdraw.withdrawRequested(),
			],
			['withdraw host earnings', () => this.hostAutoWithdraw.withdrawDue()],
			['detect paid customer refunds', () => this.refundPayments.detectDue()],
			['top up balances', () => this.autoTopUps.topUpDue()],
			['check relayer health', () => this.relayerHealth.checkDue()],
		];
		for (const [name, step] of steps) {
			if (scopedAbortSignal()?.aborted) return;
			try {
				await step();
			} catch (error) {
				this.logger.error(
					`Settlement operator step "${name}" failed; retrying on the next run`,
					error
				);
				if (isChainUnreachable(error)) return;
			}
		}
	}
}
