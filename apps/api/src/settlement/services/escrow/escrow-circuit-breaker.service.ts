/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
	type ClaimLimits,
	MIN_CLAIM_LIMIT,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import { encodeFunctionData, type PublicClient } from 'viem';
import { errorMessage } from '../../../common/utils/error/error.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { ESCROW_CIRCUIT_BREAKER } from '../../constants/escrow.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';
import {
	configuredEscrow,
	configuredPayouts,
} from '../../utils/escrow/escrow-identity.util';
import {
	escrowCustody,
	payoutsCustody,
} from '../../utils/escrow/settlement-custody.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { OperatorTransactionService } from '../operator/operator-transaction.service';

@Injectable()
export class EscrowCircuitBreakerService {
	private readonly logger = new Logger(EscrowCircuitBreakerService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly alerts: SettlementAlertService,
		private readonly transactions: OperatorTransactionService
	) {}

	async guardDue(): Promise<void> {
		const due = await this.locks.claim(
			ESCROW_CIRCUIT_BREAKER.CLAIM_KEY,
			ESCROW_CIRCUIT_BREAKER.INTERVAL_SECONDS
		);
		if (!due) return;
		try {
			await this.guard();
		} catch (error) {
			await this.locks.releaseClaim(ESCROW_CIRCUIT_BREAKER.CLAIM_KEY);
			throw error;
		}
	}

	private async guard(): Promise<void> {
		const blockNumber = await this.client.getBlockNumber();
		await Promise.all([
			this.guardEscrow(blockNumber),
			this.guardPayouts(blockNumber),
		]);
	}

	private async guardEscrow(blockNumber: bigint): Promise<void> {
		const escrowAddress = this.config.get('settlement.escrowAddress');
		const { owed, tokenBalance } = await escrowCustody(
			this.client,
			escrowAddress,
			this.config.get('settlement.usdcAddress'),
			blockNumber
		);
		if (tokenBalance >= owed) return;
		const pauseState = await this.pause().catch(
			(error: unknown) =>
				`The relayer could not pause the escrow (${errorMessage(error)}), so deposits may still be open: pause() from the Safe now.`
		);
		const limitState = await this.lowerClaimLimits().catch(
			(error: unknown) =>
				`The relayer could not lower the claim limits (${errorMessage(error)}): lowerClaimLimits from the Safe now.`
		);
		this.logger.error(
			`Escrow ${escrowAddress} is short ${MicroUsd.of(owed - tokenBalance).toUsd()} USDC at block ${blockNumber}: ${pauseState} ${limitState}`
		);
		await this.alerts.raise(
			SettlementAlertKind.ESCROW_INSOLVENT,
			`The escrow ${escrowAddress} holds ${MicroUsd.of(tokenBalance).toUsd()} USDC but owes ${MicroUsd.of(owed).toUsd()} USDC at block ${blockNumber}, a shortfall that only a contract fault or exploit can cause. ${pauseState} ${limitState} Investigate before unpausing and raising the limits from the admin Safe.`
		);
	}

	private async guardPayouts(blockNumber: bigint): Promise<void> {
		const payoutsAddress = this.config.get('settlement.supplierPayoutsAddress');
		const { owed, tokenBalance } = await payoutsCustody(
			this.client,
			payoutsAddress,
			this.config.get('settlement.usdcAddress'),
			blockNumber
		);
		if (tokenBalance >= owed) return;
		const limitState = await this.stopPostings().catch(
			(error: unknown) =>
				`The relayer could not lower the posting limit (${errorMessage(error)}): lowerPostingLimit(0) from the guardian now.`
		);
		this.logger.error(
			`Payouts ${payoutsAddress} is short ${MicroUsd.of(owed - tokenBalance).toUsd()} USDC at block ${blockNumber}: ${limitState}`
		);
		await this.alerts.raise(
			SettlementAlertKind.PAYOUTS_INSOLVENT,
			`The payouts contract ${payoutsAddress} holds ${MicroUsd.of(tokenBalance).toUsd()} USDC but owes hosts ${MicroUsd.of(owed).toUsd()} USDC at block ${blockNumber}, a shortfall that only a contract fault or exploit can cause. ${limitState} Investigate before raising the posting limit from the admin Safe.`
		);
	}

	private async stopPostings(): Promise<string> {
		const payouts = {
			address: this.config.get('settlement.supplierPayoutsAddress'),
			abi: snapflowSupplierPayoutsAbi,
		} as const;
		const relayer = this.config.get('settlement.relayerAddress');
		const [limit, guardianRole] = await Promise.all([
			this.client.readContract({ ...payouts, functionName: 'postingLimit' }),
			this.client.readContract({ ...payouts, functionName: 'GUARDIAN_ROLE' }),
		]);
		if (limit.daily === 0n) return 'Earnings postings are already stopped.';
		const canLower = await this.client.readContract({
			...payouts,
			functionName: 'hasRole',
			args: [guardianRole, relayer],
		});
		if (!canLower) {
			return `The relayer ${relayer} is not the payouts guardian, so postings continue: lowerPostingLimit(0) from the guardian now.`;
		}
		if (
			await this.pending(
				SettlementTransactionKind.LOWER_POSTING_LIMIT,
				configuredPayouts(this.config)
			)
		) {
			return 'The relayer has already sent lowerPostingLimit(0); postings stop once it lands.';
		}
		const hash = await this.transactions.send(
			SettlementTransactionKind.LOWER_POSTING_LIMIT,
			{
				to: payouts.address,
				data: encodeFunctionData({
					abi: snapflowSupplierPayoutsAbi,
					functionName: 'lowerPostingLimit',
					args: [0n],
				}),
			}
		);
		return `The relayer sent lowerPostingLimit(0) in ${hash}; postings stop once it lands.`;
	}

	private async lowerClaimLimits(): Promise<string> {
		const escrowAddress = this.config.get('settlement.escrowAddress');
		const current = await this.client.readContract({
			address: escrowAddress,
			abi: snapflowEscrowAbi,
			functionName: 'claimLimits',
		});
		if (
			current.globalHourly === MIN_CLAIM_LIMIT &&
			current.customerHourly === MIN_CLAIM_LIMIT
		) {
			return 'Claim limits are already at the minimum.';
		}
		if (await this.pending(SettlementTransactionKind.LOWER_CLAIM_LIMITS)) {
			return 'The relayer has already sent lowerClaimLimits; claims slow once it lands.';
		}
		const minimum: ClaimLimits = {
			globalHourly: MIN_CLAIM_LIMIT,
			customerHourly: MIN_CLAIM_LIMIT,
		};
		const hash = await this.transactions.send(
			SettlementTransactionKind.LOWER_CLAIM_LIMITS,
			{
				to: escrowAddress,
				data: encodeFunctionData({
					abi: snapflowEscrowAbi,
					functionName: 'lowerClaimLimits',
					args: [minimum],
				}),
			}
		);
		return `The relayer sent lowerClaimLimits to the minimum in ${hash}.`;
	}

	private async pause(): Promise<string> {
		const escrowAddress = this.config.get('settlement.escrowAddress');
		const relayer = this.config.get('settlement.relayerAddress');
		const escrow = { address: escrowAddress, abi: snapflowEscrowAbi } as const;
		const [paused, pauserRole] = await Promise.all([
			this.client.readContract({ ...escrow, functionName: 'paused' }),
			this.client.readContract({ ...escrow, functionName: 'PAUSER_ROLE' }),
		]);
		if (paused) return 'Deposits are already paused.';
		const canPause = await this.client.readContract({
			...escrow,
			functionName: 'hasRole',
			args: [pauserRole, relayer],
		});
		if (!canPause) {
			return `The relayer ${relayer} cannot pause the escrow, so deposits are still open: pause() from the Safe now.`;
		}
		if (await this.pending(SettlementTransactionKind.PAUSE_ESCROW)) {
			return 'The relayer has already sent pause(); deposits stop once it lands.';
		}
		const hash = await this.transactions.send(
			SettlementTransactionKind.PAUSE_ESCROW,
			{
				to: escrowAddress,
				data: encodeFunctionData({
					abi: snapflowEscrowAbi,
					functionName: 'pause',
				}),
			}
		);
		return `The relayer sent pause() in ${hash}; deposits stop once it lands.`;
	}

	private async pending(
		kind: SettlementTransactionKind,
		contract = configuredEscrow(this.config)
	): Promise<boolean> {
		const pending = await this.entityManager
			.fork()
			.count(SettlementTransaction, {
				...contract,
				kind,
				status: SettlementTransactionStatus.PENDING,
			});
		return pending > 0;
	}
}
