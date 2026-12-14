/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import type { Machine } from '../../../machine/entities/machine.entity';
import { EscrowAccount } from '../../entities/escrow-account.entity';
import { MachinePayoutState } from '../../enums/machine-payout-state.enum';
import { currentHostKey } from '../../queries/host-keys.query';
import { registeringHosts } from '../../queries/payout-registrations.query';
import { readyPayoutWallet } from '../../queries/payout-wallet.query';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { machinePayoutState } from '../../utils/payouts/effective-payout.util';
import { ChainClockService } from '../escrow/chain-clock.service';

@Injectable()
export class MachinePayoutStateService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly chainClock: ChainClockService
	) {}

	async forMachine(
		machine: Pick<Machine, 'id' | 'organizationId'>
	): Promise<MachinePayoutState> {
		const manager = this.entityManager.fork();
		const escrow = configuredEscrow(this.config);
		const host = await currentHostKey(manager, machine.id);
		if (!host) return MachinePayoutState.UNREGISTERED;
		const [account, payoutWallet, registering, now] = await Promise.all([
			manager.findOne(EscrowAccount, { ...escrow, address: host }),
			readyPayoutWallet(manager, machine.organizationId),
			registeringHosts(manager, escrow, [host]),
			this.chainClock.now(),
		]);
		return machinePayoutState({
			account,
			payoutWallet,
			registering: registering.has(host),
			now,
		});
	}
}
