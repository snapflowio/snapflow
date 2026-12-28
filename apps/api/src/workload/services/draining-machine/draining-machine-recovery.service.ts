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
import { InjectRedis } from '@nestjs-modules/ioredis';
import { SECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import Redis from 'ioredis';
import { settleSequentially } from '../../../common/utils/concurrency/sequential-async.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import type { Machine } from '../../../machine/entities/machine.entity';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import {
	DRAINING_CURSOR,
	DRAINING_MIGRATION_LOCK_TTL_SECONDS,
	type DrainingCursor,
	drainingCursorKey,
} from '../../constants/draining-machine.constants';
import { WORKLOAD_WORKER_LIMITS } from '../../constants/workload.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../enums/workload-owner-kind.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadRepository } from '../../repositories/workload.repository';
import {
	KEYSET_ORDER,
	pageAfterCursor,
	workloadsAfterCursor,
} from '../../utils/keyset-batch.util';
import { getStateChangeLockKey } from '../../utils/lock-key.util';
import { inPlaceRecoveryIntent } from '../../utils/runtime/workload-runtime-intent.util';
import { WorkloadBackupRequestService } from '../backup/workload-backup-request.service';

const RETRY_COOLDOWN_HOURS = 12;
const RETRY_COOLDOWN_SECONDS = RETRY_COOLDOWN_HOURS * SECONDS_PER_HOUR;

function backupRetryKey(workloadId: string): string {
	return `draining:backup-retry:${workloadId}`;
}

function recoverKey(workloadId: string): string {
	return `draining:recover:${workloadId}`;
}

@Injectable()
export class DrainingMachineRecoveryService {
	private readonly logger = new Logger(DrainingMachineRecoveryService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly backupRequests: WorkloadBackupRequestService,
		@InjectRedis() private readonly redis: Redis
	) {}

	private drainingPage(
		cursor: DrainingCursor,
		machineId: string,
		where: FilterQuery<Workload>
	): Promise<Workload[]> {
		const limit = WORKLOAD_WORKER_LIMITS.drainingSandboxBatchSize;
		return pageAfterCursor(
			this.redis,
			drainingCursorKey(cursor, machineId),
			limit,
			(after) =>
				this.entityManager.find(Workload, workloadsAfterCursor(where, after), {
					orderBy: KEYSET_ORDER,
					limit,
				})
		);
	}

	async retryErroredBackups(machineId: string): Promise<void> {
		const sandboxes = await this.drainingPage(
			DRAINING_CURSOR.BACKUP_RETRY,
			machineId,
			{
				ownerKind: WorkloadOwnerKind.SANDBOX,
				$or: [
					{
						machineId,
						state: WorkloadState.STOPPED,
						recoverable: false,
						desiredState: WorkloadDesiredState.STOPPED,
						backupState: BackupState.ERROR,
					},
					{
						machineId,
						state: WorkloadState.ERROR,
						recoverable: false,
						backupState: { $in: [BackupState.ERROR, BackupState.NONE] },
						desiredState: { $ne: WorkloadDesiredState.DESTROYED },
					},
				],
			}
		);

		await settleSequentially(sandboxes, async (workload) => {
			if (
				!(await this.redisLockProvider.claim(
					backupRetryKey(workload.id),
					RETRY_COOLDOWN_SECONDS
				))
			) {
				return;
			}
			try {
				await this.backupRequests.setBackupPending(workload);
				this.logger.log(
					`Retried backup for workload ${workload.id} on draining machine ${machineId}`
				);
			} catch (error) {
				this.logger.error(
					`Failed to retry backup for workload ${workload.id} on draining machine ${machineId}`,
					error
				);
				await this.redisLockProvider.releaseClaim(backupRetryKey(workload.id));
			}
		});
	}

	async recoverRecoverableWorkloads(machine: Machine): Promise<void> {
		const sandboxes = await this.drainingPage(
			DRAINING_CURSOR.RECOVER,
			machine.id,
			{
				machineId: machine.id,
				recoverable: true,
				state: WorkloadState.ERROR,
				pending: false,
				desiredState: { $ne: WorkloadDesiredState.DESTROYED },
				backupSnapshot: { $ne: null },
			}
		);
		if (sandboxes.length === 0) {
			return;
		}

		await settleSequentially(sandboxes, async (workload) => {
			await this.redisLockProvider.runExclusive(
				getStateChangeLockKey(workload.id),
				DRAINING_MIGRATION_LOCK_TTL_SECONDS,
				async () => {
					if (
						await this.redisLockProvider.claim(
							recoverKey(workload.id),
							RETRY_COOLDOWN_SECONDS
						)
					) {
						await this.recoverInPlace(workload, machine.id);
					}
				}
			);
		});
	}

	private async recoverInPlace(
		workload: Workload,
		machineId: string
	): Promise<void> {
		try {
			await this.workloadRepository.updateWhere(workload.id, {
				updateData: { desiredState: WorkloadDesiredState.STOPPED },
				whereCondition: { state: WorkloadState.ERROR, machineId },
				runtimeIntent: inPlaceRecoveryIntent(workload),
			});
			this.logger.log(
				`Recovering workload ${workload.id} on draining machine ${machineId}`
			);
		} catch (error) {
			this.logger.error(
				`Failed to recover workload ${workload.id} on draining machine ${machineId}`,
				error
			);
		}
	}
}
