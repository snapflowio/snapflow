/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';
import { ImageReference } from '@snapflow/schemas/registry/values/image-reference.value';
import { IsolatedEntityManagerContext } from '../../../common/decorators/isolated-entity-manager-context.decorator';
import { TrackJobExecution } from '../../../common/decorators/track-job-execution.decorator';
import { TrackedJobs } from '../../../common/utils/concurrency/tracked-jobs.util';
import { apiError } from '../../../common/utils/error/api-error.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { Job } from '../../../machine-job/entities/job.entity';
import { BACKUP_JOB_TYPES } from '../../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../../machine-job/enums/resource-type.enum';
import { Registry } from '../../../registry/entities/registry.entity';
import { RegistryService } from '../../../registry/services/registry.service';
import { RegistryImageCleanupService } from '../../../registry/services/registry-image-cleanup.service';
import { SnapshotManagerRegistryService } from '../../../registry/services/snapshot-manager-registry.service';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import {
	WORKLOAD_BACKUP_LOCK_TTL_SECONDS,
	workloadBackupLockKey,
} from '../../constants/workload-backup.constants';
import { WorkloadEvents } from '../../constants/workload-events.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadErrorCode } from '../../enums/workload-error-code.enum';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadOwnerKind } from '../../enums/workload-owner-kind.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadArchivedEvent } from '../../events/workload-archived.event';
import { WorkloadBackupCompletedEvent } from '../../events/workload-backup-completed.event';
import {
	backupRepository,
	backupSnapshotName,
} from '../../utils/backup-repository.util';
import { WorkloadBackupStateService } from './workload-backup-state.service';

const BACKUP_PRUNE_BLOCKING_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.RESTORING,
	WorkloadState.ARCHIVING,
]);

type SetBackupPendingOptions = Readonly<{
	replaceCompleted?: boolean;
}>;

@Injectable()
export class WorkloadBackupRequestService extends TrackedJobs {
	protected readonly logger = new Logger(WorkloadBackupRequestService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly registries: RegistryService,
		private readonly snapshotManagerRegistry: SnapshotManagerRegistryService,
		private readonly registryImages: RegistryImageCleanupService,
		private readonly backupState: WorkloadBackupStateService,
		private readonly redisLockProvider: RedisLockProvider
	) {
		super();
	}

	async setBackupPending(
		workload: Workload,
		{ replaceCompleted = false }: SetBackupPendingOptions = {}
	): Promise<void> {
		if (workload.backupState === BackupState.COMPLETED && !replaceCompleted) {
			return;
		}

		if (!isBackupEligible(workload)) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.STATE_INVALID,
					'A backup needs a started, stopped or errored sandbox that is placed on a machine. Wait for the sandbox to settle, then try again.'
				)
			);
		}

		if (
			workload.backupState === BackupState.IN_PROGRESS ||
			workload.backupState === BackupState.PENDING
		) {
			return;
		}

		const registry = await this.backupRegistryFor(workload);
		if (!registry) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.BACKUP_UNAVAILABLE,
					`Backups are unavailable right now. Try again later; if it keeps happening, contact ${SUPPORT_EMAIL}.`
				)
			);
		}

		await this.backupState.update(workload.id, BackupState.PENDING, {
			backupSnapshot: backupSnapshotName(registry, workload.id, new Date()),
			backupRegistryId: registry.id,
		});
	}

	@OnEvent(WorkloadEvents.ARCHIVED)
	@TrackJobExecution()
	@IsolatedEntityManagerContext()
	async handleWorkloadArchivedEvent(
		event: WorkloadArchivedEvent
	): Promise<void> {
		const workload = await this.currentWorkload(event.workload.id);
		if (workload) await this.setBackupPending(workload);
	}

	@OnEvent(WorkloadEvents.BACKUP_COMPLETED)
	@TrackJobExecution()
	@IsolatedEntityManagerContext()
	async handleWorkloadBackupCompletedEvent(
		event: WorkloadBackupCompletedEvent
	): Promise<void> {
		await this.redisLockProvider.runExclusive(
			workloadBackupLockKey(event.workload.id),
			WORKLOAD_BACKUP_LOCK_TTL_SECONDS,
			() => this.pruneSupersededBackups(event.workload.id)
		);
	}

	private async backupRegistryFor(
		workload: Workload
	): Promise<Registry | null> {
		if (!workload.backupRegistryId) {
			return this.snapshotManagerRegistry.backup();
		}
		return this.registries.findOne(workload.backupRegistryId);
	}

	private async pruneSupersededBackups(workloadId: string): Promise<void> {
		const workload = await this.currentWorkload(workloadId);
		if (
			!workload?.backupSnapshot ||
			!workload.backupRegistryId ||
			workload.backupState !== BackupState.COMPLETED ||
			BACKUP_PRUNE_BLOCKING_STATES.has(workload.state) ||
			(await this.backupJobOpen(workload.id))
		) {
			return;
		}
		const keptTag = ImageReference.parse(
			workload.backupSnapshot
		).manifestReference;
		const registry = await this.registries.findOne(workload.backupRegistryId);
		if (!keptTag || !registry) return;
		try {
			const deleted = await this.registryImages.deleteTagsExcept(
				backupRepository(registry, workload.id),
				registry,
				[keptTag]
			);
			if (deleted > 0) {
				this.logger.debug(
					`Removed ${deleted} superseded backups of workload ${workload.id}`
				);
			}
		} catch (error) {
			this.logger.error(
				`Failed to remove superseded backups of workload ${workload.id}: ${errorMessage(error)}`
			);
		}
	}

	private async backupJobOpen(workloadId: string): Promise<boolean> {
		return (
			(await this.entityManager.count(Job, {
				resourceType: ResourceType.WORKLOAD,
				resourceId: workloadId,
				type: { $in: [...BACKUP_JOB_TYPES] },
				completedAt: null,
			})) > 0
		);
	}

	private currentWorkload(workloadId: string): Promise<Workload | null> {
		return this.entityManager.findOne(Workload, { id: workloadId });
	}
}

function isBackupEligible(workload: Workload): boolean {
	if (
		workload.ownerKind !== WorkloadOwnerKind.SANDBOX ||
		workload.runtimeLifecycle === WorkloadLifecycle.DESTROYED
	) {
		return false;
	}
	switch (workload.state) {
		case WorkloadState.STARTED:
		case WorkloadState.ARCHIVING:
			return true;
		case WorkloadState.STOPPED:
		case WorkloadState.ERROR:
			return Boolean(workload.machineId);
		default:
			return false;
	}
}
