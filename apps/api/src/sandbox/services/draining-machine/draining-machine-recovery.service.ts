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
import { inPlaceRecoveryIntent } from '../../../machine/utils/desired-state/sandbox-runtime-intent.util';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import {
	DRAINING_CURSOR,
	DRAINING_MIGRATION_LOCK_TTL_SECONDS,
	type DrainingCursor,
	drainingCursorKey,
} from '../../constants/draining-machine.constants';
import { SANDBOX_WORKER_LIMITS } from '../../constants/sandbox.constants';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxDesiredState } from '../../enums/sandbox-desired-state.enum';
import { SandboxState } from '../../enums/sandbox-state.enum';
import { SandboxRepository } from '../../repositories/sandbox.repository';
import {
	KEYSET_ORDER,
	pageAfterCursor,
	sandboxesAfterCursor,
} from '../../utils/keyset-batch.util';
import { getStateChangeLockKey } from '../../utils/lock-key.util';
import { SandboxBackupRequestService } from '../backup/sandbox-backup-request.service';

const RETRY_COOLDOWN_HOURS = 12;
const RETRY_COOLDOWN_SECONDS = RETRY_COOLDOWN_HOURS * SECONDS_PER_HOUR;

function backupRetryKey(sandboxId: string): string {
	return `draining:backup-retry:${sandboxId}`;
}

function recoverKey(sandboxId: string): string {
	return `draining:recover:${sandboxId}`;
}

@Injectable()
export class DrainingMachineRecoveryService {
	private readonly logger = new Logger(DrainingMachineRecoveryService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxRepository: SandboxRepository,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly backupRequests: SandboxBackupRequestService,
		@InjectRedis() private readonly redis: Redis
	) {}

	private drainingPage(
		cursor: DrainingCursor,
		machineId: string,
		where: FilterQuery<Sandbox>
	): Promise<Sandbox[]> {
		const limit = SANDBOX_WORKER_LIMITS.drainingSandboxBatchSize;
		return pageAfterCursor(
			this.redis,
			drainingCursorKey(cursor, machineId),
			limit,
			(after) =>
				this.entityManager.find(Sandbox, sandboxesAfterCursor(where, after), {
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
				$or: [
					{
						machineId,
						state: SandboxState.STOPPED,
						recoverable: false,
						desiredState: SandboxDesiredState.STOPPED,
						backupState: BackupState.ERROR,
					},
					{
						machineId,
						state: SandboxState.ERROR,
						recoverable: false,
						backupState: { $in: [BackupState.ERROR, BackupState.NONE] },
						desiredState: { $ne: SandboxDesiredState.DESTROYED },
					},
				],
			}
		);

		await settleSequentially(sandboxes, async (sandbox) => {
			if (
				!(await this.redisLockProvider.claim(
					backupRetryKey(sandbox.id),
					RETRY_COOLDOWN_SECONDS
				))
			) {
				return;
			}
			try {
				await this.backupRequests.setBackupPending(sandbox);
				this.logger.log(
					`Retried backup for sandbox ${sandbox.id} on draining machine ${machineId}`
				);
			} catch (error) {
				this.logger.error(
					`Failed to retry backup for sandbox ${sandbox.id} on draining machine ${machineId}`,
					error
				);
				await this.redisLockProvider.releaseClaim(backupRetryKey(sandbox.id));
			}
		});
	}

	async recoverRecoverableSandboxes(machine: Machine): Promise<void> {
		const sandboxes = await this.drainingPage(
			DRAINING_CURSOR.RECOVER,
			machine.id,
			{
				machineId: machine.id,
				recoverable: true,
				state: SandboxState.ERROR,
				pending: false,
				desiredState: { $ne: SandboxDesiredState.DESTROYED },
				backupSnapshot: { $ne: null },
			}
		);
		if (sandboxes.length === 0) {
			return;
		}

		await settleSequentially(sandboxes, async (sandbox) => {
			await this.redisLockProvider.runExclusive(
				getStateChangeLockKey(sandbox.id),
				DRAINING_MIGRATION_LOCK_TTL_SECONDS,
				async () => {
					if (
						await this.redisLockProvider.claim(
							recoverKey(sandbox.id),
							RETRY_COOLDOWN_SECONDS
						)
					) {
						await this.recoverInPlace(sandbox, machine.id);
					}
				}
			);
		});
	}

	private async recoverInPlace(
		sandbox: Sandbox,
		machineId: string
	): Promise<void> {
		try {
			await this.sandboxRepository.updateWhere(sandbox.id, {
				updateData: { desiredState: SandboxDesiredState.STOPPED },
				whereCondition: { state: SandboxState.ERROR, machineId },
				runtimeIntent: inPlaceRecoveryIntent(sandbox),
			});
			this.logger.log(
				`Recovering sandbox ${sandbox.id} on draining machine ${machineId}`
			);
		} catch (error) {
			this.logger.error(
				`Failed to recover sandbox ${sandbox.id} on draining machine ${machineId}`,
				error
			);
		}
	}
}
