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
import type { EscrowClaimItem } from '../../../types/escrow.types';
import type { HostSettlementItem } from '../../../types/host-settlement.types';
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

type ClaimableItems =
	| {
			items: HostSettlementItem[];
			claims: EscrowClaimItem[];
			hostShare: bigint;
			failure: null;
	  }
	| { failure: string };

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
		const relayFee = microUsd(settlement.relayFeeMicroUsd);
		const withdraws = withdrawsEarnings(relayFee);
		const claimable = await this.claimable(manager, settlement, withdraws);
		if (claimable.failure !== null) {
			return this.fail(settlement, claimable.failure);
		}
		const data = hostSettlementCalldata(
			hostWithdrawalOf(
				settlement,
				this.config.get('settlement.relayerAddress')
			),
			settlement.signature,
			claimable.claims
		);
		const simulation = await this.chain.simulate(data, claimable.items.length);
		if (simulation.failure !== null) {
			return this.fail(settlement, simulation.failure);
		}
		if (withdraws && relayFee < simulation.requiredFee) {
			return this.fail(settlement, HOST_SETTLEMENT_FAILURE.UNDERPAID);
		}
		if (!withdraws && claimable.hostShare < simulation.requiredFee) {
			return this.fail(settlement, HOST_SETTLEMENT_FAILURE.BELOW_GAS);
		}
		if (withdraws) {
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
				claims: claimable.items,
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

	private async claimable(
		manager: EntityManager,
		settlement: HostSettlement,
		withdraws: boolean
	): Promise<ClaimableItems> {
		const claiming = await this.transactions.claimingChannels(
			manager,
			settlement.id
		);
		const items = settlement.items.filter(
			({ paymentChannelId }) => !claiming.has(paymentChannelId)
		);
		const claims = await settlementClaims(manager, items);
		const withdrawalOnly: ClaimableItems = {
			items: [],
			claims: [],
			hostShare: 0n,
			failure: null,
		};
		const unpaid: ClaimableItems = {
			failure: HOST_SETTLEMENT_FAILURE.UNPAID,
		};
		if (claims.length === 0) return withdraws ? withdrawalOnly : unpaid;
		const claimed = await this.chain.simulateClaimBatch(claims);
		if (claimed.failure !== null) return { failure: claimed.failure };
		if (claimed.paid > 0n) {
			return { items, claims, hostShare: claimed.hostShare, failure: null };
		}
		return withdraws ? withdrawalOnly : unpaid;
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
