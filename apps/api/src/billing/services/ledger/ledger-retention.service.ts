/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { addDays } from '../../../common/utils/time.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	deleteLedgerTransactions,
	lockBroughtForwardTransactionIds,
	lockExpiredLedgerTransactionIds,
	removedLedgerBalances,
} from '../../queries/ledger-retention.query';
import { broughtForwardPostings } from '../../utils/ledger/ledger-brought-forward.util';
import { BillingLedgerService } from './billing-ledger.service';

export interface LedgerPurgeLimits {
	retentionDays: number;
	batchSize: number;
	maximumBatches: number;
}

@Injectable()
export class LedgerRetentionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly ledger: BillingLedgerService
	) {}

	async purge(limits: LedgerPurgeLimits): Promise<number> {
		let purged = 0;
		for (let batch = 0; batch < limits.maximumBatches; batch += 1) {
			const expired = await this.entityManager
				.fork()
				.transactional((manager) => this.purgeBatch(manager, limits));
			purged += expired;
			if (expired < limits.batchSize) break;
		}
		return purged;
	}

	private async purgeBatch(
		manager: EntityManager,
		{ retentionDays, batchSize }: LedgerPurgeLimits
	): Promise<number> {
		const cutoff = addDays(await databaseNow(manager), -retentionDays);
		const expired = await lockExpiredLedgerTransactionIds(
			manager,
			cutoff,
			batchSize
		);
		if (expired.length === 0) return 0;
		const removed = [
			...expired,
			...(await lockBroughtForwardTransactionIds(manager)),
		];
		const postings = broughtForwardPostings(
			await removedLedgerBalances(manager, removed),
			{ cutoff, reference: randomUUID() }
		);
		await deleteLedgerTransactions(manager, removed);
		for (const posting of postings) await this.ledger.post(manager, posting);
		await manager.flush();
		return expired.length;
	}
}
