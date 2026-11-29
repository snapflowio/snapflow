/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { openChannelsForOtherFeeReceivers } from '../../queries/fee-receiver-channels.query';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';

@Injectable()
export class FeeReceiverGuardService implements OnApplicationBootstrap {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService
	) {}

	async onApplicationBootstrap(): Promise<void> {
		const feeReceiver = this.config.get('settlement.feeReceiverAddress');
		const open = await openChannelsForOtherFeeReceivers(
			this.entityManager.fork(),
			configuredEscrow(this.config),
			feeReceiver
		);
		if (open === 0) return;
		throw new Error(
			`SETTLEMENT_FEE_RECEIVER_ADDRESS is ${feeReceiver}, but ${open} open payment channels were created for another fee receiver, and their vouchers can no longer be signed; settle them under the previous fee receiver before changing it, or restore the previous value`
		);
	}
}
