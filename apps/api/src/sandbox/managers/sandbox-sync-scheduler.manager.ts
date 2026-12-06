/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, QueryOrder } from '@mikro-orm/core';
import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import {
	SECONDS_PER_DAY,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import Redis from 'ioredis';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { MachineService } from '../../machine/services/machine.service';
import { BackupState } from '../../volume/enums/backup-state.enum';
import {
	MACHINE_UNAVAILABLE_GRACE_MINUTES,
	SANDBOX_WORKER_LIMITS,
} from '../constants/sandbox.constants';
import {
	ARCHIVABLE_STATES,
	ARCHIVE_ACTIONABLE_BACKUP_STATES,
	ARCHIVE_STRANDABLE_BACKUP_STATES,
	SYNCHRONIZATION_TERMINAL_STATES,
} from '../constants/sandbox-state-machine.constants';
import { Sandbox } from '../entities/sandbox.entity';
import { SandboxDesiredState } from '../enums/sandbox-desired-state.enum';
import { SandboxState } from '../enums/sandbox-state.enum';
import {
	ARCHIVE_ON_SILENT_MACHINE_SQL,
	PENDING_ON_UNAVAILABLE_MACHINE_SQL,
} from '../queries/sandbox-sync.query';
import { SandboxManager } from './sandbox.manager';

const STATE_SYNC_MACHINE_CURSOR_KEY = 'sync-states-machine-cursor';
const RESTORING_STATE_SYNC_MACHINE_CURSOR_KEY =
	'sync-restoring-states-machine-cursor';
const STATE_SYNC_MACHINE_LOCK_TTL_MINUTES = 5;
const STATE_SYNC_MACHINE_LOCK_TTL_SECONDS =
	STATE_SYNC_MACHINE_LOCK_TTL_MINUTES * SECONDS_PER_MINUTE;
const RESTORING_SYNC_MACHINE_LOCK_TTL_SECONDS = 60;
const ARCHIVED_SYNC_LOCK_TTL_SECONDS = 30;
const ARCHIVED_SYNC_LOCK_KEY = 'sync-archived-states';
const UNAVAILABLE_MACHINE_SYNC_LOCK_KEY =
	'sync-pending-on-unavailable-machines';
const UNAVAILABLE_MACHINE_SYNC_LOCK_TTL_SECONDS = 60;
const UNASSIGNED_MACHINE_LOCK_SUFFIX = 'unassigned';
const SANDBOX_CURSOR_KEY_SUFFIX = ':sandbox-cursor';
const SANDBOX_CURSOR_TTL_SECONDS = SECONDS_PER_DAY;
const FIRST_SANDBOX_CURSOR = '';
const STATE_SYNC_EXCLUDED_STATES: readonly SandboxState[] = [
	SandboxState.RESTORING,
	SandboxState.SNAPSHOTTING,
	...SYNCHRONIZATION_TERMINAL_STATES,
];

@Injectable()
export class SandboxSyncScheduler {
	private readonly logger = new Logger(SandboxSyncScheduler.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineService: MachineService,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly sandboxManager: SandboxManager,
		@InjectRedis() private readonly redis: Redis
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async syncStates(): Promise<void> {
		const machineIds: (string | null)[] = [
			null,
			...(await this.readyMachineIdsPage(STATE_SYNC_MACHINE_CURSOR_KEY)),
		];

		await this.settleEach(
			machineIds,
			(machineId) => `machine ${machineId ?? UNASSIGNED_MACHINE_LOCK_SUFFIX}`,
			(machineId) =>
				this.syncMachineSandboxes(
					`sync-states:${machineId ?? UNASSIGNED_MACHINE_LOCK_SUFFIX}`,
					STATE_SYNC_MACHINE_LOCK_TTL_SECONDS,
					{
						machineId,
						state: { $nin: STATE_SYNC_EXCLUDED_STATES },
						pending: true,
					},
					machineId === null
						? SANDBOX_WORKER_LIMITS.unassignedStateSyncBatchSize
						: SANDBOX_WORKER_LIMITS.stateSyncPerMachineBatchSize
				)
		);
	}

	@CreateRequestContext()
	async syncRestoringStates(): Promise<void> {
		const machineIds = await this.readyMachineIdsPage(
			RESTORING_STATE_SYNC_MACHINE_CURSOR_KEY
		);

		await this.settleEach(
			machineIds,
			(machineId) => `machine ${machineId}`,
			(machineId) =>
				this.syncMachineSandboxes(
					`sync-restoring-states:${machineId}`,
					RESTORING_SYNC_MACHINE_LOCK_TTL_SECONDS,
					{ machineId, state: SandboxState.RESTORING, pending: true },
					SANDBOX_WORKER_LIMITS.stateSyncPerMachineBatchSize
				)
		);
	}

	@CreateRequestContext()
	async syncPendingOnUnavailableMachines(): Promise<void> {
		await this.redisLockProvider.runExclusive(
			UNAVAILABLE_MACHINE_SYNC_LOCK_KEY,
			UNAVAILABLE_MACHINE_SYNC_LOCK_TTL_SECONDS,
			async () => {
				const limit = SANDBOX_WORKER_LIMITS.stateSyncPerMachineBatchSize;
				const rows = await this.pageAfterCursor(
					UNAVAILABLE_MACHINE_SYNC_LOCK_KEY,
					limit,
					(after) =>
						this.entityManager.execute<{ id: string }[]>(
							PENDING_ON_UNAVAILABLE_MACHINE_SQL,
							[
								MachineState.READY,
								after ?? FIRST_SANDBOX_CURSOR,
								SandboxState.RESTORING,
								SandboxDesiredState.STOPPED,
								MACHINE_UNAVAILABLE_GRACE_MINUTES,
								limit,
							]
						)
				);
				await this.syncAll(rows);
			}
		);
	}

	@CreateRequestContext()
	async syncArchivedStates(): Promise<void> {
		await this.redisLockProvider.runExclusive(
			ARCHIVED_SYNC_LOCK_KEY,
			ARCHIVED_SYNC_LOCK_TTL_SECONDS,
			async () => {
				const sandboxes = await this.entityManager.find(
					Sandbox,
					{
						state: { $in: ARCHIVABLE_STATES },
						desiredState: SandboxDesiredState.ARCHIVED,
						backupState: { $in: ARCHIVE_ACTIONABLE_BACKUP_STATES },
						$not: {
							state: SandboxState.ERROR,
							backupState: BackupState.ERROR,
						},
					},
					{
						fields: ['id'],
						limit: SANDBOX_WORKER_LIMITS.archivedCompletionBatchSize,
						orderBy: { updatedAt: QueryOrder.ASC, id: QueryOrder.ASC },
					}
				);
				const stranded = await this.entityManager.execute<{ id: string }[]>(
					ARCHIVE_ON_SILENT_MACHINE_SQL,
					[
						SandboxDesiredState.ARCHIVED,
						ARCHIVABLE_STATES,
						ARCHIVE_STRANDABLE_BACKUP_STATES,
						MachineState.READY,
						MACHINE_UNAVAILABLE_GRACE_MINUTES,
						SANDBOX_WORKER_LIMITS.archivedCompletionBatchSize,
					]
				);
				await this.syncAll([...sandboxes, ...stranded]);
			}
		);
	}

	private async readyMachineIdsPage(cursorKey: string): Promise<string[]> {
		const cursor = await this.redis.get(cursorKey);
		let machineIds = await this.machineService.findReadyIdsPage(
			cursor,
			SANDBOX_WORKER_LIMITS.readyMachineBatchSize
		);
		if (machineIds.length === 0 && cursor) {
			machineIds = await this.machineService.findReadyIdsPage(
				null,
				SANDBOX_WORKER_LIMITS.readyMachineBatchSize
			);
		}
		const nextCursor = machineIds.at(-1);
		if (nextCursor) await this.redis.set(cursorKey, nextCursor);
		else await this.redis.del(cursorKey);
		return machineIds;
	}

	private async pageAfterCursor<Row extends { id: string }>(
		bucketKey: string,
		limit: number,
		fetch: (after: string | null) => Promise<Row[]>
	): Promise<Row[]> {
		const cursorKey = `${bucketKey}${SANDBOX_CURSOR_KEY_SUFFIX}`;
		const cursor = await this.redis.get(cursorKey);
		let page = await fetch(cursor);
		if (page.length === 0 && cursor) page = await fetch(null);
		const last = page.at(-1);
		if (last && page.length >= limit) {
			await this.redis.set(
				cursorKey,
				last.id,
				'EX',
				SANDBOX_CURSOR_TTL_SECONDS
			);
		} else {
			await this.redis.del(cursorKey);
		}
		return page;
	}

	private async syncMachineSandboxes(
		machineLockKey: string,
		lockTtlSeconds: number,
		where: FilterQuery<Sandbox>,
		limit: number
	): Promise<void> {
		await this.redisLockProvider.runExclusive(
			machineLockKey,
			lockTtlSeconds,
			async () => {
				const sandboxes = await this.pageAfterCursor(
					machineLockKey,
					limit,
					(after) =>
						this.entityManager.find(
							Sandbox,
							after === null
								? where
								: { $and: [where, { id: { $gt: after } }] },
							{
								fields: ['id'],
								orderBy: { id: QueryOrder.ASC },
								limit,
							}
						)
				);
				await this.syncAll(sandboxes);
			}
		);
	}

	private async syncAll(sandboxes: readonly { id: string }[]): Promise<void> {
		await this.settleEach(
			sandboxes,
			({ id }) => `sandbox ${id}`,
			({ id }) => this.sandboxManager.syncInstanceState(id)
		);
	}

	private async settleEach<Item>(
		items: readonly Item[],
		describe: (item: Item) => string,
		operation: (item: Item) => Promise<void>
	): Promise<void> {
		const results = await settleSequentially(items, operation);
		for (const [index, item] of items.entries()) {
			const result = results[index];
			if (result?.status === 'rejected') {
				this.logger.error(
					`State sync of ${describe(item)} failed: ${errorMessage(result.reason)}`
				);
			}
		}
	}
}
