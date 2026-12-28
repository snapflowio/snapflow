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
import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import Redis from 'ioredis';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { MachineService } from '../../machine/services/machine.service';
import { BackupState } from '../../volume/enums/backup-state.enum';
import {
	MACHINE_UNAVAILABLE_GRACE_MINUTES,
	UNAVAILABLE_MACHINE_SYNC,
	WORKLOAD_WORKER_LIMITS,
} from '../constants/workload.constants';
import {
	ARCHIVABLE_STATES,
	ARCHIVE_ACTIONABLE_BACKUP_STATES,
	ARCHIVE_STRANDABLE_BACKUP_STATES,
	SYNCHRONIZATION_TERMINAL_STATES,
} from '../constants/workload-state-machine.constants';
import { Workload } from '../entities/workload.entity';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadState } from '../enums/workload-state.enum';
import {
	ARCHIVE_ON_SILENT_MACHINE_SQL,
	PENDING_ON_UNAVAILABLE_MACHINE_SQL,
} from '../queries/workload-sync.query';
import {
	KEYSET_ORDER,
	pageAfterCursor,
	workloadsAfterCursor,
} from '../utils/keyset-batch.util';
import { WorkloadManager } from './workload.manager';

const STATE_SYNC_MACHINE_BUCKET = 'sync-states-machines';
const RESTORING_STATE_SYNC_MACHINE_BUCKET = 'sync-restoring-states-machines';
const STATE_SYNC_MACHINE_LOCK_TTL_MINUTES = 5;
const STATE_SYNC_MACHINE_LOCK_TTL_SECONDS =
	STATE_SYNC_MACHINE_LOCK_TTL_MINUTES * SECONDS_PER_MINUTE;
const RESTORING_SYNC_MACHINE_LOCK_TTL_SECONDS = 60;
const UNASSIGNED_MACHINE_LOCK_SUFFIX = 'unassigned';
const FIRST_WORKLOAD_CURSOR = '';
const STATE_SYNC_EXCLUDED_STATES: readonly WorkloadState[] = [
	WorkloadState.RESTORING,
	WorkloadState.SNAPSHOTTING,
	...SYNCHRONIZATION_TERMINAL_STATES,
];

@Injectable()
export class WorkloadSyncScheduler {
	private readonly logger = new Logger(WorkloadSyncScheduler.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineService: MachineService,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly workloadManager: WorkloadManager,
		@InjectRedis() private readonly redis: Redis
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async syncStates(): Promise<void> {
		const machineIds: (string | null)[] = [
			null,
			...(await this.readyMachineIdsPage(STATE_SYNC_MACHINE_BUCKET)),
		];

		await this.settleEach(
			machineIds,
			(machineId) => `machine ${machineId ?? UNASSIGNED_MACHINE_LOCK_SUFFIX}`,
			(machineId) =>
				this.syncMachineWorkloads(
					`sync-states:${machineId ?? UNASSIGNED_MACHINE_LOCK_SUFFIX}`,
					STATE_SYNC_MACHINE_LOCK_TTL_SECONDS,
					{
						machineId,
						state: { $nin: STATE_SYNC_EXCLUDED_STATES },
						pending: true,
					},
					machineId === null
						? WORKLOAD_WORKER_LIMITS.unassignedStateSyncBatchSize
						: WORKLOAD_WORKER_LIMITS.stateSyncPerMachineBatchSize
				)
		);
	}

	@CreateRequestContext()
	async syncRestoringStates(): Promise<void> {
		const machineIds = await this.readyMachineIdsPage(
			RESTORING_STATE_SYNC_MACHINE_BUCKET
		);

		await this.settleEach(
			machineIds,
			(machineId) => `machine ${machineId}`,
			(machineId) =>
				this.syncMachineWorkloads(
					`sync-restoring-states:${machineId}`,
					RESTORING_SYNC_MACHINE_LOCK_TTL_SECONDS,
					{ machineId, state: WorkloadState.RESTORING, pending: true },
					WORKLOAD_WORKER_LIMITS.stateSyncPerMachineBatchSize
				)
		);
	}

	@CreateRequestContext()
	async syncPendingOnUnavailableMachines(): Promise<void> {
		const limit = WORKLOAD_WORKER_LIMITS.stateSyncPerMachineBatchSize;
		const rows = await pageAfterCursor(
			this.redis,
			UNAVAILABLE_MACHINE_SYNC.JOB,
			limit,
			(after) =>
				this.entityManager.execute<{ id: string }[]>(
					PENDING_ON_UNAVAILABLE_MACHINE_SQL,
					[
						MachineState.READY,
						after ?? FIRST_WORKLOAD_CURSOR,
						WorkloadState.RESTORING,
						WorkloadDesiredState.STOPPED,
						MACHINE_UNAVAILABLE_GRACE_MINUTES,
						limit,
					]
				)
		);
		await this.syncAll(rows);
	}

	@CreateRequestContext()
	async syncArchivedStates(): Promise<void> {
		const sandboxes = await this.entityManager.find(
			Workload,
			{
				state: { $in: ARCHIVABLE_STATES },
				desiredState: WorkloadDesiredState.ARCHIVED,
				backupState: { $in: ARCHIVE_ACTIONABLE_BACKUP_STATES },
				$not: {
					state: WorkloadState.ERROR,
					backupState: BackupState.ERROR,
				},
			},
			{
				fields: ['id'],
				limit: WORKLOAD_WORKER_LIMITS.archivedCompletionBatchSize,
				orderBy: { updatedAt: QueryOrder.ASC, id: QueryOrder.ASC },
			}
		);
		const stranded = await this.entityManager.execute<{ id: string }[]>(
			ARCHIVE_ON_SILENT_MACHINE_SQL,
			[
				WorkloadDesiredState.ARCHIVED,
				ARCHIVABLE_STATES,
				ARCHIVE_STRANDABLE_BACKUP_STATES,
				MachineState.READY,
				MACHINE_UNAVAILABLE_GRACE_MINUTES,
				WORKLOAD_WORKER_LIMITS.archivedCompletionBatchSize,
			]
		);
		await this.syncAll([...sandboxes, ...stranded]);
	}

	private async readyMachineIdsPage(bucketKey: string): Promise<string[]> {
		const { readyMachineBatchSize } = WORKLOAD_WORKER_LIMITS;
		const machines = await pageAfterCursor(
			this.redis,
			bucketKey,
			readyMachineBatchSize,
			async (after) =>
				(
					await this.machineService.findReadyIdsPage(
						after,
						readyMachineBatchSize
					)
				).map((id) => ({ id }))
		);
		return machines.map(({ id }) => id);
	}

	private async syncMachineWorkloads(
		machineLockKey: string,
		lockTtlSeconds: number,
		where: FilterQuery<Workload>,
		limit: number
	): Promise<void> {
		await this.redisLockProvider.runExclusive(
			machineLockKey,
			lockTtlSeconds,
			async () => {
				const sandboxes = await pageAfterCursor(
					this.redis,
					machineLockKey,
					limit,
					(after) =>
						this.entityManager.find(
							Workload,
							workloadsAfterCursor(where, after),
							{
								fields: ['id'],
								orderBy: KEYSET_ORDER,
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
			({ id }) => `workload ${id}`,
			({ id }) => this.workloadManager.syncInstanceState(id)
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
