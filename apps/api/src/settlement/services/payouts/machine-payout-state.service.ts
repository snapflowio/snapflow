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
import { MachinePayoutState } from '../../enums/payouts/machine-payout-state.enum';
import { currentHostKey } from '../../queries/host-keys.query';
import { registeringHosts } from '../../queries/payouts/payout-registrations.query';
import { readyPayoutWallet } from '../../queries/payouts/payout-wallet.query';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import { machinePayoutState } from '../../utils/payouts/effective-payout.util';
import { ChainClockService } from '../escrow/chain-clock.service';
import { SupplierAccountService } from './supplier-account.service';

@Injectable()
export class MachinePayoutStateService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly chainClock: ChainClockService,
		private readonly suppliers: SupplierAccountService
	) {}

	async forMachine(
		machine: Pick<Machine, 'id' | 'organizationId'>
	): Promise<MachinePayoutState> {
		const manager = this.entityManager.fork();
		const payouts = configuredPayouts(this.config);
		const host = await currentHostKey(manager, machine.id);
		if (!host) return MachinePayoutState.UNREGISTERED;
		const [account, payoutWallet, registering, now] = await Promise.all([
			this.suppliers.projected(host, manager),
			readyPayoutWallet(manager, machine.organizationId),
			registeringHosts(manager, payouts, [host]),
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
