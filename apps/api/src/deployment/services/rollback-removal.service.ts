/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Rollback } from '../entities/rollback.entity';
import {
	discardableRollbackIds,
	referencedRollbackImages,
} from '../queries/rollback.query';
import { RollbackImageService } from './rollback-image.service';

@Injectable()
export class RollbackRemovalService {
	private readonly logger = new Logger(RollbackRemovalService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly images: RollbackImageService
	) {}

	async remove(
		manager: EntityManager,
		where: FilterQuery<Rollback>
	): Promise<void> {
		await manager.nativeUpdate(
			Rollback,
			{ $and: [where, { removedAt: null }] },
			{ removedAt: await databaseNow(manager) }
		);
	}

	async discardRemoved(): Promise<void> {
		for (const id of await discardableRollbackIds(this.entityManager.fork())) {
			try {
				await this.discard(id);
			} catch (error) {
				this.logger.error(
					`Could not discard rollback ${id}: ${errorMessage(error)}`
				);
			}
		}
	}

	private async discard(id: string): Promise<void> {
		const manager = this.entityManager.fork();
		const rollback = await manager.findOne(Rollback, { id });
		if (!rollback) return;
		await this.images.exclusively(rollback.organizationId, () =>
			this.discardImages(manager, rollback)
		);
	}

	private async discardImages(
		manager: EntityManager,
		rollback: Rollback
	): Promise<void> {
		const { id } = rollback;
		const unrecorded = await this.images.withdrawCopies(manager, rollback);
		if (!unrecorded) return;
		const refs = [
			...new Set([
				...unrecorded,
				...Object.values(rollback.images).filter((ref) =>
					this.images.isCopy(ref)
				),
			]),
		];
		const kept = await referencedRollbackImages(manager, refs, id);
		for (const ref of refs) {
			if (kept.has(ref)) continue;
			scopedAbortSignal()?.throwIfAborted();
			await this.images.delete(ref);
		}
		await manager.nativeDelete(Rollback, { id });
	}
}
