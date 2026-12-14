/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { RETENTION_POLICY } from '../../common/constants/retention-policy.constants';
import { pruneExpiredIdempotencyRecords } from '../queries/idempotency-retention.query';

@Injectable()
export class IdempotencyPrunerService {
	private readonly logger = new Logger(IdempotencyPrunerService.name);

	constructor(private readonly entityManager: EntityManager) {}

	async prune(): Promise<void> {
		const manager = this.entityManager.fork();
		let deleted = 0;
		let batch: number;
		do {
			batch = await pruneExpiredIdempotencyRecords(
				manager,
				RETENTION_POLICY.idempotencyPruneBatchSize
			);
			deleted += batch;
		} while (batch === RETENTION_POLICY.idempotencyPruneBatchSize);
		if (deleted > 0) this.logger.log(`Pruned ${deleted} idempotency records`);
	}
}
