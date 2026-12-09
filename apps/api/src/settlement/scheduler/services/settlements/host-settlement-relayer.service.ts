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
import { Injectable, Logger } from '@nestjs/common';
import { addSeconds } from '../../../../common/utils/time.util';
import { TypedConfigService } from '../../../../config/services/typed-config.service';
import {
	HOST_SETTLEMENT_FAILURE,
	HOST_WITHDRAWAL_SIGNATURE_SECONDS,
	SETTLEMENT_OPERATOR,
} from '../../../constants/host-settlement.constants';
import { HostSettlement } from '../../../entities/host-settlement.entity';
import { HostSettlementStatus } from '../../../enums/host-settlement-status.enum';
import { SettlementTransactionKind } from '../../../enums/settlement-transaction-kind.enum';
import { settlementClaims } from '../../../queries/settlement-claims.query';
import { ChainClockService } from '../../../services/escrow/chain-clock.service';
import { HostSettlementChainService } from '../../../services/settlements/host-settlement-chain.service';
import { HostSettlementOutcomeService } from '../../../services/settlements/host-settlement-outcome.service';
import { microUsd } from '../../../utils/escrow/escrow-amount.util';
import { configuredEscrow } from '../../../utils/escrow/escrow-identity.util';
import {
	failQueued,
	relayEach,
} from '../../../utils/operator/operator-queue.util';
import { hostEarningsState } from '../../../utils/payouts/host-earnings.util';
import {
	hostSettlementCalldata,
	hostWithdrawalOf,
	withdrawsEarnings,
} from '../../../utils/settlements/host-settlement-call.util';
import { OperatorTransactionService } from '../operator/operator-transaction.service';

@Injectable()
export class HostSettlementRelayerService {
	private readonly logger = new Logger(HostSettlementRelayerService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly chain: HostSettlementChainService,
		private readonly transactions: OperatorTransactionService,
		private readonly outcomes: HostSettlementOutcomeService,
		private readonly chainClock: ChainClockService
	) {}

	async relayQueued(): Promise<void> {
		const queued = await this.entityManager.fork().find(
			HostSettlement,
			{
				...configuredEscrow(this.config),
				status: HostSettlementStatus.QUEUED,
			},
			{
				orderBy: { createdAt: QueryOrder.ASC },
				limit: SETTLEMENT_OPERATOR.BATCH_SIZE,
			}
		);
		await relayEach(queued, this.logger, {
			relay: ({ id }) => this.relay(id),
			fail: (settlement, reason) => this.fail(settlement, reason),
		});
	}

	private async relay(hostSettlementId: string): Promise<void> {
		const manager = this.entityManager.fork();
		const settlement = await manager.findOneOrFail(HostSettlement, {
			id: hostSettlementId,
		});
		const now = await this.chainClock.now();
		if (
			settlement.deadline <=
			addSeconds(now, HOST_WITHDRAWAL_SIGNATURE_SECONDS.MINIMUM_REMAINING)
		) {
			return this.fail(settlement, HOST_SETTLEMENT_FAILURE.EXPIRED);
		}
		const claims = await settlementClaims(manager, settlement.items);
		const data = hostSettlementCalldata(
			hostWithdrawalOf(
				settlement,
				this.config.get('settlement.relayerAddress')
			),
			settlement.signature,
			claims
		);
		const simulation = await this.chain.simulate(data, settlement.items.length);
		if (simulation.failure !== null) {
			return this.fail(settlement, simulation.failure);
		}
		const relayFee = microUsd(settlement.relayFeeMicroUsd);
		if (withdrawsEarnings(relayFee) && relayFee < simulation.requiredFee) {
			return this.fail(settlement, HOST_SETTLEMENT_FAILURE.UNDERPAID);
		}
		if (claims.length > 0) {
			const claimed = await this.chain.simulateClaimBatch(claims);
			if (claimed.failure !== null)
				return this.fail(settlement, claimed.failure);
			if (claimed.paid === 0n) {
				return this.fail(settlement, HOST_SETTLEMENT_FAILURE.UNPAID);
			}
			if (
				!withdrawsEarnings(relayFee) &&
				claimed.hostShare < simulation.requiredFee
			) {
				return this.fail(settlement, HOST_SETTLEMENT_FAILURE.BELOW_GAS);
			}
		}
		if (withdrawsEarnings(relayFee)) {
			const { availableMicroUsd } = hostEarningsState(
				await this.chain.hostEarnings(settlement.hostAddress)
			);
			if (availableMicroUsd < relayFee) {
				return this.fail(
					settlement,
					HOST_SETTLEMENT_FAILURE.EARNINGS_WITHDRAWN
				);
			}
		}
		await this.transactions.send(
			SettlementTransactionKind.HOST_SETTLEMENT,
			{
				to: this.config.get('settlement.escrowAddress'),
				data,
				gas: simulation.gas,
			},
			{
				hostAddress: settlement.hostAddress,
				hostSettlementId: settlement.id,
				claims: settlement.items,
			},
			async (manager, hash) => {
				const current = await manager.findOneOrFail(
					HostSettlement,
					{ id: settlement.id, status: HostSettlementStatus.QUEUED },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				manager.assign(current, {
					status: HostSettlementStatus.SENT,
					transactionHash: hash,
					error: null,
				});
			}
		);
	}

	private fail(
		settlement: Pick<HostSettlement, 'id'>,
		reason: string
	): Promise<void> {
		return failQueued(this.entityManager, this.logger, this.outcomes, {
			id: settlement.id,
			description: `Host settlement ${settlement.id}`,
			reason,
		});
	}
}
