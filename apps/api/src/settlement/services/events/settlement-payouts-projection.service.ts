/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable } from '@nestjs/common';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import type { Address, PublicClient } from 'viem';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { HostNoticeKind } from '../../../notification/constants/notice.constants';
import { HostNoticeEvent } from '../../../notification/events/host-notice.event';
import {
	enqueueHostNotice,
	noticeKey,
} from '../../../notification/utils/notice-outbox.util';
import { ZERO_MICRO_USD } from '../../constants/escrow.constants';
import { SETTLEMENT_WAKE_TOPIC } from '../../constants/payment-channel.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { HostWithdrawal } from '../../entities/payouts/host-withdrawal.entity';
import type { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { HostWithdrawalSource } from '../../enums/payouts/host-withdrawal-source.enum';
import { SanctionsCaseSide } from '../../enums/sanctions/sanctions-case-side.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import { projectionSupplierAccount } from '../../queries/escrow/escrow-projection-records.query';
import { hostKeyOwner } from '../../queries/host-keys.query';
import { hostWithdrawalTransactionId } from '../../queries/payouts/host-withdrawal-transaction.query';
import type {
	EscrowIdentity,
	PayoutsLog,
	PayoutsLogOf,
	ProjectedSettlementEvent,
} from '../../types/escrow.types';
import { projected } from '../../utils/escrow/escrow-projection.util';
import {
	cancelPayoutChange,
	noticePayoutChange,
	pinPayout,
	schedulePayoutChange,
} from '../../utils/escrow/payout-pin-projection.util';
import { supplierEarningsData } from '../../utils/payouts/supplier-earnings.util';
import { SettlementTermsService } from '../chain/settlement-terms.service';
import { SanctionsSubjectService } from '../sanctions/sanctions-subject.service';

export interface PayoutsProjectionScope {
	manager: EntityManager;
	payouts: EscrowIdentity;
	blockTimestamp: Date;
}

@Injectable()
export class SettlementPayoutsProjectionService {
	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly wakes: ControlWakeService,
		private readonly settlementTerms: SettlementTermsService,
		private readonly subjects: SanctionsSubjectService
	) {}

	async apply(
		scope: PayoutsProjectionScope,
		log: PayoutsLog
	): Promise<ProjectedSettlementEvent> {
		switch (log.eventName) {
			case 'PostingRecorded':
			case 'EarningsReduced':
				await this.refreshSupplier(scope, log, log.args.host);
				return projected({ hostAddress: log.args.host });
			case 'HostWithdrawn':
				return this.hostWithdrawn(scope, log);
			case 'RelayFeePaid':
				return this.relayFeePaid(scope, log);
			case 'PayoutAddressSet':
				return this.payoutAddressSet(scope, log);
			case 'PayoutChangeScheduled':
				schedulePayoutChange(
					await this.supplier(scope, log, log.args.host),
					log
				);
				await this.screenPin(scope.manager, log.args.host, log.args.pending);
				return this.noticePayoutChange(scope, log);
			case 'PayoutChangeCancelled':
				cancelPayoutChange(await this.supplier(scope, log, log.args.host));
				return this.noticePayoutChange(scope, log);
			case 'PostingLimitSet':
			case 'TreasurySet':
				this.settlementTerms.invalidateGoverned();
				return projected();
			default:
				return projected();
		}
	}

	private supplier(
		{ manager, payouts }: PayoutsProjectionScope,
		log: PayoutsLog,
		host: Address
	): Promise<SupplierAccount> {
		return projectionSupplierAccount(
			manager,
			payouts,
			host,
			Number(log.blockNumber)
		);
	}

	private async refreshSupplier(
		scope: PayoutsProjectionScope,
		log: PayoutsLog,
		host: Address
	): Promise<void> {
		const account = await this.supplier(scope, log, host);
		const earnings = await this.client.readContract({
			address: scope.payouts.contractAddress,
			abi: snapflowSupplierPayoutsAbi,
			functionName: 'hostEarningsOf',
			args: [host],
		});
		scope.manager.assign(account, supplierEarningsData(earnings));
	}

	private async hostWithdrawn(
		scope: PayoutsProjectionScope,
		log: PayoutsLogOf<'HostWithdrawn'>
	): Promise<ProjectedSettlementEvent> {
		const { host, payout, amount } = log.args;
		await this.refreshSupplier(scope, log, host);
		const transactionId = await hostWithdrawalTransactionId(
			scope.manager,
			scope.payouts.chainId,
			log.transactionHash
		);
		const owner = await hostKeyOwner(scope.manager, host);
		scope.manager.create(HostWithdrawal, {
			chainId: scope.payouts.chainId,
			hostAddress: host,
			hostOrganizationId: owner?.organizationId ?? null,
			payoutAddress: payout,
			amountMicroUsd: amount.toString(),
			relayFeeMicroUsd: ZERO_MICRO_USD,
			source: transactionId
				? HostWithdrawalSource.AUTOMATIC
				: HostWithdrawalSource.SELF,
			transactionId,
			txHash: log.transactionHash,
			logIndex: log.logIndex,
			blockTime: scope.blockTimestamp,
		});
		await scope.manager.flush();
		if (owner) {
			const kind = HostNoticeKind.PAYOUT_SENT;
			await enqueueHostNotice(
				scope.manager,
				new HostNoticeEvent(
					owner.organizationId,
					noticeKey(kind, log.transactionHash, log.logIndex),
					{
						kind,
						payoutAddress: payout,
						amountMicroUsd: amount.toString(),
						transactionHash: log.transactionHash,
					},
					scope.blockTimestamp
				)
			);
		}
		return projected({ hostAddress: host });
	}

	private async relayFeePaid(
		{ manager, payouts }: PayoutsProjectionScope,
		log: PayoutsLogOf<'RelayFeePaid'>
	): Promise<ProjectedSettlementEvent> {
		const { host, fee } = log.args;
		const withdrawal = await manager.findOne(HostWithdrawal, {
			chainId: payouts.chainId,
			txHash: log.transactionHash,
			hostAddress: host,
		});
		if (!withdrawal) {
			throw new Error(
				`Relay fee in ${log.transactionHash} has no host withdrawal`
			);
		}
		withdrawal.relayFeeMicroUsd = fee.toString();
		return projected({ hostAddress: host });
	}

	private async payoutAddressSet(
		scope: PayoutsProjectionScope,
		log: PayoutsLogOf<'PayoutAddressSet'>
	): Promise<ProjectedSettlementEvent> {
		const { host, payout } = log.args;
		const account = await this.supplier(scope, log, host);
		pinPayout(account, payout);
		await this.screenPin(scope.manager, host, payout);
		if (account.machineId) this.wake(scope.manager, account.machineId);
		return projected({ hostAddress: host });
	}

	private async noticePayoutChange(
		{ manager, blockTimestamp }: PayoutsProjectionScope,
		log: PayoutsLogOf<'PayoutChangeScheduled' | 'PayoutChangeCancelled'>
	): Promise<ProjectedSettlementEvent> {
		const noticed = await noticePayoutChange(manager, log, blockTimestamp);
		if (noticed) this.wake(manager, noticed.machineId);
		return projected({ hostAddress: log.args.host });
	}

	private async screenPin(
		manager: EntityManager,
		host: Address,
		payout: Address
	): Promise<void> {
		const owner = await hostKeyOwner(manager, host);
		await this.subjects.observeIn(manager, {
			kind: SanctionsSubjectKind.PAYOUT_PIN,
			reference: payout.toLowerCase(),
			organizationId: owner?.organizationId ?? null,
			side: SanctionsCaseSide.HOST,
			address: payout,
		});
	}

	private wake(manager: EntityManager, machineId: string): void {
		this.wakes.notifyAfterCommit(manager, SETTLEMENT_WAKE_TOPIC, [machineId]);
	}
}
