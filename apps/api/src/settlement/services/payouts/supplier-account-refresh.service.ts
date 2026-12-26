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
import { Injectable } from '@nestjs/common';
import { chunks } from '../../../common/utils/array-chunks.util';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { SUPPLIER_ACCOUNT_REFRESH } from '../../constants/host-payouts.constants';
import { SETTLEMENT_WAKE_TOPIC } from '../../constants/payment-channel.constants';
import { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { maturedSupplierAccountIds } from '../../queries/payouts/matured-supplier-accounts.query';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import { supplierEarningsData } from '../../utils/payouts/supplier-earnings.util';
import { ChainClockService } from '../escrow/chain-clock.service';
import { SupplierAccountService } from './supplier-account.service';

@Injectable()
export class SupplierAccountRefreshService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly chainClock: ChainClockService,
		private readonly suppliers: SupplierAccountService,
		private readonly wakes: ControlWakeService
	) {}

	async refreshMatured(): Promise<void> {
		const matured = await maturedSupplierAccountIds(
			this.entityManager.fork(),
			configuredPayouts(this.config),
			await this.chainClock.now(),
			SUPPLIER_ACCOUNT_REFRESH.RUN_LIMIT
		);
		for (const ids of chunks(matured, SUPPLIER_ACCOUNT_REFRESH.BATCH_SIZE)) {
			scopedAbortSignal()?.throwIfAborted();
			await this.entityManager
				.fork()
				.transactional((manager) => this.refresh(manager, ids));
		}
	}

	private async refresh(
		manager: EntityManager,
		ids: readonly string[]
	): Promise<void> {
		const accounts = await manager.find(
			SupplierAccount,
			{ id: { $in: [...ids] } },
			{ orderBy: { id: 'asc' }, lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const earnings = await this.suppliers.earningsMany(
			accounts.map(({ hostAddress }) => hostAddress)
		);
		for (const account of accounts) {
			const current = earnings.get(account.hostAddress);
			if (!current) continue;
			manager.assign(account, supplierEarningsData(current));
		}
		this.wakes.notifyAfterCommit(
			manager,
			SETTLEMENT_WAKE_TOPIC,
			accounts.flatMap(({ machineId }) => machineId ?? [])
		);
	}
}
