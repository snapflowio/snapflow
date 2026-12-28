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
import { addSeconds } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { HOST_PAYOUT_RELAY } from '../../constants/host-payouts.constants';
import {
	PAYOUT_REGISTRATION_FAILURE,
	PAYOUT_REGISTRATION_SIGNATURE_SECONDS,
} from '../../constants/payout-registration.constants';
import { HostPayoutRegistration } from '../../entities/payouts/host-payout-registration.entity';
import { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { HostPayoutRegistrationStatus } from '../../enums/payouts/host-payout-registration-status.enum';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { hostKeyOwner } from '../../queries/host-keys.query';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import {
	failQueued,
	relayEach,
} from '../../utils/operator/operator-queue.util';
import { payoutRegistrationCalldata } from '../../utils/payouts/payout-registration-call.util';
import { ChainClockService } from '../escrow/chain-clock.service';
import { OperatorTransactionService } from '../operator/operator-transaction.service';
import { SanctionsPayoutGuardService } from '../sanctions/sanctions-payout-guard.service';
import { HostPayoutRegistrationService } from './host-payout-registration.service';

@Injectable()
export class PayoutRegistrationRelayerService {
	private readonly logger = new Logger(PayoutRegistrationRelayerService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly registrations: HostPayoutRegistrationService,
		private readonly transactions: OperatorTransactionService,
		private readonly chainClock: ChainClockService,
		private readonly payoutGuard: SanctionsPayoutGuardService
	) {}

	async relayQueued(): Promise<void> {
		const queued = await this.entityManager.fork().find(
			HostPayoutRegistration,
			{
				...configuredPayouts(this.config),
				status: HostPayoutRegistrationStatus.QUEUED,
			},
			{
				orderBy: { createdAt: QueryOrder.ASC },
				limit: HOST_PAYOUT_RELAY.BATCH_SIZE,
			}
		);
		await relayEach(queued, this.logger, {
			relay: (registration) => this.relay(registration),
			fail: (registration, reason) => this.fail(registration, reason),
		});
	}

	private async relay(registration: HostPayoutRegistration): Promise<void> {
		const now = await this.chainClock.now();
		if (
			registration.deadline <=
			addSeconds(now, PAYOUT_REGISTRATION_SIGNATURE_SECONDS.MINIMUM_REMAINING)
		) {
			return this.fail(registration, PAYOUT_REGISTRATION_FAILURE.EXPIRED);
		}
		const owner = await hostKeyOwner(
			this.entityManager.fork(),
			registration.hostAddress
		);
		if (
			owner &&
			(await this.payoutGuard.pinRefused(
				owner.organizationId,
				registration.payoutAddress
			))
		) {
			return this.fail(registration, PAYOUT_REGISTRATION_FAILURE.SANCTIONED);
		}
		const simulation = await this.registrations.simulate(registration);
		if (simulation.failure !== null) {
			return this.fail(registration, simulation.failure);
		}
		await this.transactions.send(
			SettlementTransactionKind.PAYOUT_REGISTRATION,
			{
				to: this.config.get('settlement.supplierPayoutsAddress'),
				data: payoutRegistrationCalldata(registration, registration.signature),
				gas: simulation.gas,
			},
			{ hostAddress: registration.hostAddress },
			async (manager, hash) => {
				const [current, transaction] = await Promise.all([
					manager.findOneOrFail(
						HostPayoutRegistration,
						{
							id: registration.id,
							status: HostPayoutRegistrationStatus.QUEUED,
						},
						{ lockMode: LockMode.PESSIMISTIC_WRITE }
					),
					manager.findOneOrFail(SettlementTransaction, {
						chainId: registration.chainId,
						transactionHash: hash,
					}),
				]);
				manager.assign(current, {
					status: HostPayoutRegistrationStatus.SENT,
					transactionId: transaction.id,
					error: null,
				});
			}
		);
	}

	private fail(
		registration: Pick<HostPayoutRegistration, 'id'>,
		reason: string
	): Promise<void> {
		return failQueued(this.entityManager, this.logger, this.registrations, {
			id: registration.id,
			description: `Payout registration ${registration.id}`,
			reason,
		});
	}
}
