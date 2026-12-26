/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	type BeforeApplicationShutdown,
	Injectable,
	Logger,
} from '@nestjs/common';
import { nextCronRun } from '@snapflow/schemas/common/utils/cron.util';
import { isRetryableWorkerError } from '../../../common/utils/error/classify-exception.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addSeconds } from '../../../common/utils/time.util';
import { databaseNow } from '../../database/utils/database-time.util';
import { CRON_DISPATCH_BATCH_SIZE } from '../constants/cron-dispatch.constants';
import {
	claimDueCronOwner,
	dueCronOwnerIds,
	rescheduleCronOwner,
} from '../queries/cron-dispatch.query';
import type { CronDispatchTarget } from '../types/cron-dispatch.types';

interface ClaimedCronOwner {
	dueAt: Date;
	claimedAt: Date;
}

@Injectable()
export class CronDispatchService implements BeforeApplicationShutdown {
	private readonly logger = new Logger(CronDispatchService.name);
	private readonly starting = new Map<CronDispatchTarget, Set<Promise<void>>>();

	constructor(private readonly entityManager: EntityManager) {}

	async beforeApplicationShutdown(): Promise<void> {
		await Promise.all([...this.starting.values()].flatMap((runs) => [...runs]));
	}

	async dispatch(target: CronDispatchTarget): Promise<void> {
		const manager = this.entityManager.fork();
		const { tableName } = manager.getMetadata(target.entity);
		const ownerIds = await dueCronOwnerIds(
			manager,
			tableName,
			await databaseNow(manager),
			CRON_DISPATCH_BATCH_SIZE - this.startingRuns(target).size
		);
		for (const ownerId of ownerIds) {
			try {
				await this.dispatchOwner(target, tableName, ownerId);
			} catch (error) {
				this.logger.error(
					`Could not start the due run of ${tableName} ${ownerId}: ${errorMessage(error)}`
				);
				if (!isRetryableWorkerError(error)) {
					await this.abandonRun(
						target,
						tableName,
						ownerId,
						errorMessage(error)
					);
				}
			}
		}
	}

	private async abandonRun(
		target: CronDispatchTarget,
		table: string,
		ownerId: string,
		reason: string
	): Promise<void> {
		try {
			const abandoned = await this.entityManager
				.fork()
				.transactional((manager) => this.claim(manager, table, ownerId));
			if (!abandoned) return;
			await this.entityManager
				.fork()
				.transactional((manager) =>
					target.recordFailure(manager, ownerId, reason)
				);
		} catch (error) {
			this.logger.error(
				`Could not record the failed run of ${table} ${ownerId}: ${errorMessage(error)}`
			);
		}
	}

	private async claim(
		manager: EntityManager,
		table: string,
		ownerId: string
	): Promise<ClaimedCronOwner | null> {
		const now = await databaseNow(manager);
		const owner = await claimDueCronOwner(manager, table, ownerId, now);
		if (!owner) return null;
		await rescheduleCronOwner(
			manager,
			table,
			ownerId,
			nextCronRun(owner.cronExpression, owner.timezone, now)
		);
		return { dueAt: owner.dueAt, claimedAt: now };
	}

	private async dispatchOwner(
		target: CronDispatchTarget,
		table: string,
		ownerId: string
	): Promise<void> {
		const followUps: (() => Promise<unknown>)[] = [];
		await this.entityManager.fork().transactional(async (manager) => {
			const claimed = await this.claim(manager, table, ownerId);
			if (!claimed) return;
			const { dueAt, claimedAt } = claimed;
			await target.start(manager, ownerId, {
				dueAt,
				missed: addSeconds(dueAt, target.catchUpSeconds) < claimedAt,
				afterCommit: (work) => followUps.push(work),
			});
		});
		for (const work of followUps) {
			this.track(target, `${table} ${ownerId}`, work);
		}
	}

	private track(
		target: CronDispatchTarget,
		owner: string,
		work: () => Promise<unknown>
	): void {
		const runs = this.startingRuns(target);
		const run: Promise<void> = work()
			.then(
				() => undefined,
				(error: unknown) =>
					this.logger.warn(
						`The due run of ${owner} did not start: ${errorMessage(error)}`
					)
			)
			.finally(() => runs.delete(run));
		runs.add(run);
	}

	private startingRuns(target: CronDispatchTarget): Set<Promise<void>> {
		const runs = this.starting.get(target) ?? new Set();
		this.starting.set(target, runs);
		return runs;
	}
}
