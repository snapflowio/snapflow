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
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import { type ContractErrorName, encodeFunctionData, type Hash } from 'viem';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { isChainUnreachable } from '../../../common/utils/error/chain-unreachable.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	CONTRACT_REDUCTION_REASON,
	EARNINGS_REDUCTION_RELAY,
} from '../../constants/earnings.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { EarningsReduction } from '../../entities/earnings/earnings-reduction.entity';
import { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { EarningsReductionReason } from '../../enums/earnings/earnings-reduction-reason.enum';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { lockedConfirmedCase } from '../../queries/sanctions/service-stopping-cases.query';
import {
	callRevertReason,
	isDefinitiveRevert,
} from '../../utils/chain-error.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { OperatorTransactionService } from '../operator/operator-transaction.service';
import { SupplierAccountService } from '../payouts/supplier-account.service';
import { EarningsReductionSettlementService } from './earnings-reduction-settlement.service';

const NOTHING_LOCKED = 'NothingLocked' satisfies ContractErrorName<
	typeof snapflowSupplierPayoutsAbi
>;

const NOTHING_TAKEN = 0n;

class ReductionNoLongerQueued extends Error {}

@Injectable()
export class EarningsReductionRelayerService {
	private readonly logger = new Logger(EarningsReductionRelayerService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly transactions: OperatorTransactionService,
		private readonly suppliers: SupplierAccountService,
		private readonly settlements: EarningsReductionSettlementService,
		private readonly alerts: SettlementAlertService
	) {}

	async relayQueued(): Promise<void> {
		const queued = await this.entityManager.fork().find(
			EarningsReduction,
			{ transactionId: null, settledAt: null },
			{
				orderBy: { createdAt: 'asc', id: 'asc' },
				limit: EARNINGS_REDUCTION_RELAY.BATCH_SIZE,
			}
		);
		for (const reduction of queued) {
			scopedAbortSignal()?.throwIfAborted();
			await this.relay(reduction);
		}
	}

	private async relay(reduction: EarningsReduction): Promise<void> {
		try {
			const { locked } = await this.suppliers.earnings(reduction.hostAddress);
			if (locked === NOTHING_TAKEN) {
				await this.settleUnsent(reduction.id);
				return;
			}
			await this.transactions.send(
				SettlementTransactionKind.EARNINGS_REDUCTION,
				{
					to: configuredPayouts(this.config).contractAddress,
					data: encodeFunctionData({
						abi: snapflowSupplierPayoutsAbi,
						functionName: 'reduceLocked',
						args: [
							reduction.hostAddress,
							microUsd(reduction.amountMicroUsd),
							CONTRACT_REDUCTION_REASON[reduction.reason],
							reduction.ref,
						],
					}),
				},
				{ hostAddress: reduction.hostAddress },
				(manager, hash) => this.markSent(manager, reduction, hash)
			);
		} catch (error) {
			if (error instanceof ReductionNoLongerQueued) return;
			if (isChainUnreachable(error)) throw error;
			if (
				isDefinitiveRevert(error) &&
				callRevertReason(error, snapflowSupplierPayoutsAbi) === NOTHING_LOCKED
			) {
				await this.settleUnsent(reduction.id);
				return;
			}
			await this.alerts.raise(
				SettlementAlertKind.POSTING_FAILED,
				`Reducing the locked earnings of host ${reduction.hostAddress} by ${reduction.amountMicroUsd} micro-USD failed; it stays queued and is sent again: ${errorMessage(error)}`,
				reduction.id
			);
		}
	}

	private async settleUnsent(reductionId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const reduction = await manager.findOne(
				EarningsReduction,
				{ id: reductionId, transactionId: null },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!reduction) return;
			this.logger.warn(
				`Host ${reduction.hostAddress} has no locked earnings left; earnings reduction ${reduction.id} is settled without a transaction`
			);
			await this.settlements.settle(manager, reduction, NOTHING_TAKEN);
		});
	}

	private async markSent(
		manager: EntityManager,
		{
			id: reductionId,
			reason,
			hostOrganizationId,
		}: Pick<EarningsReduction, 'id' | 'reason' | 'hostOrganizationId'>,
		hash: Hash
	): Promise<void> {
		if (
			reason === EarningsReductionReason.SANCTIONS_BLOCK &&
			(await lockedConfirmedCase(manager, hostOrganizationId)) === null
		) {
			throw new ReductionNoLongerQueued(
				`Earnings reduction ${reductionId} blocks earnings for a sanctions case that staff no longer confirm; it is not sent`
			);
		}
		const transaction = await manager.findOneOrFail(SettlementTransaction, {
			transactionHash: hash,
		});
		const marked = await manager.nativeUpdate(
			EarningsReduction,
			{ id: reductionId, transactionId: null, settledAt: null },
			{ transactionId: transaction.id }
		);
		if (marked === 0) {
			throw new ReductionNoLongerQueued(
				`Earnings reduction ${reductionId} was settled or withdrawn before it was sent`
			);
		}
	}
}
