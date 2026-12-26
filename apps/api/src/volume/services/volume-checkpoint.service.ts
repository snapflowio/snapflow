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
import { pollUntil } from '../../common/utils/concurrency/poll-until.util';
import { Machine } from '../../machine/entities/machine.entity';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import { JobService } from '../../machine-job/services/job.service';
import { backupDetachedVolumePayload } from '../../machine-job/utils/job-payloads.util';
import { machineLost } from '../../workload/managers/actions/workload.action';
import { VOLUME_CHECKPOINT_POLL_MILLISECONDS } from '../constants/volume-backup.constants';
import { Volume } from '../entities/volume.entity';
import { VolumeBackup } from '../entities/volume-backup.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';
import { VolumeState } from '../enums/volume-state.enum';
import { VolumeAttachmentService } from './volume-attachment.service';
import { VolumeBackupService } from './volume-backup.service';
import { VolumeOperationService } from './volume-operation.service';

function isBusy({ id, state, activeAttachmentId }: Volume): boolean {
	return (
		state === VolumeState.RESTORING ||
		state === VolumeState.RESIZING ||
		activeAttachmentId === id
	);
}

const CHECKPOINT_POLLING = {
	intervalMilliseconds: VOLUME_CHECKPOINT_POLL_MILLISECONDS,
} as const;

async function assertMachineReachable(
	manager: EntityManager,
	machineId: string | null | undefined,
	outcome: string
): Promise<void> {
	const machine = machineId
		? await manager.findOne(Machine, { id: machineId })
		: null;
	if (machineLost(machine)) {
		throw new Error(`The machine went offline before ${outcome}`);
	}
}

@Injectable()
export class VolumeCheckpointService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly attachments: VolumeAttachmentService,
		private readonly backups: VolumeBackupService,
		private readonly operations: VolumeOperationService,
		private readonly jobs: JobService
	) {}

	create(volumeId: string): Promise<string | null> {
		return this.entityManager.fork().transactional(async (manager) => {
			const volume = await this.lock(manager, volumeId);
			const { homeMachineId, organizationId } = volume;
			return homeMachineId && organizationId
				? this.queueBackup(manager, volume, homeMachineId, organizationId, {
						yieldsToAttachment: false,
					})
				: null;
		});
	}

	async queueBackup(
		manager: EntityManager,
		volume: Volume,
		machineId: string,
		organizationId: string,
		{ yieldsToAttachment }: { yieldsToAttachment: boolean }
	): Promise<string> {
		this.attachments.claimCustody(volume, machineId);
		await manager.flush();
		const [request] = await this.backups.prepareForWorkload(
			volume.id,
			machineId,
			organizationId,
			[volume.id]
		);
		await this.jobs.createJob(
			manager,
			JobType.BACKUP_DETACHED_VOLUME,
			machineId,
			ResourceType.VOLUME,
			volume.id,
			backupDetachedVolumePayload(request, yieldsToAttachment)
		);
		return request.artifactId;
	}

	async completedAt(
		volumeId: string,
		artifactId: string
	): Promise<Date | null> {
		const { completedAt } = await this.entityManager
			.fork()
			.findOneOrFail(VolumeBackup, {
				artifactId,
				volumeId,
				state: VolumeBackupState.COMPLETED,
			});
		return completedAt ?? null;
	}

	async awaitCreated(artifactId: string, signal: AbortSignal): Promise<void> {
		await pollUntil(
			async () => {
				const manager = this.entityManager.fork();
				const { state, errorReason, machineId } = await manager.findOneOrFail(
					VolumeBackup,
					{ artifactId }
				);
				if (state === VolumeBackupState.COMPLETED) return true;
				if (state === VolumeBackupState.ERROR) {
					throw new Error(errorReason ?? `Volume backup ${artifactId} failed`);
				}
				await assertMachineReachable(
					manager,
					machineId,
					`backup ${artifactId} finished`
				);
				return null;
			},
			{ ...CHECKPOINT_POLLING, signal }
		);
	}

	async restore(
		volumeId: string,
		artifactId: string,
		machineId: string,
		signal: AbortSignal
	): Promise<boolean> {
		const { state, homeMachineId } = await this.entityManager
			.fork()
			.findOneOrFail(Volume, { id: volumeId });
		if (state === VolumeState.RESTORING && homeMachineId !== machineId) {
			await this.awaitIdle(volumeId, signal);
		}
		return this.queueRestore(volumeId, artifactId, machineId);
	}

	async awaitReady(volumeId: string, signal: AbortSignal): Promise<void> {
		await this.awaitIdle(volumeId, signal);
		const { state, errorReason } = await this.entityManager
			.fork()
			.findOneOrFail(Volume, { id: volumeId });
		if (state !== VolumeState.READY) {
			throw new Error(errorReason ?? `Volume ${volumeId} is ${state}`);
		}
	}

	async awaitIdle(volumeId: string, signal: AbortSignal): Promise<void> {
		await pollUntil(
			async () => {
				const manager = this.entityManager.fork();
				const volume = await manager.findOneOrFail(Volume, { id: volumeId });
				if (!isBusy(volume)) return true;
				await assertMachineReachable(
					manager,
					volume.homeMachineId,
					`it finished its work on volume ${volumeId}`
				);
				return null;
			},
			{ ...CHECKPOINT_POLLING, signal }
		);
	}

	private queueRestore(
		volumeId: string,
		artifactId: string,
		machineId: string
	): Promise<boolean> {
		return this.entityManager.fork().transactional(async (manager) => {
			const volume = await this.lock(manager, volumeId);
			const backup = await manager.findOneOrFail(VolumeBackup, {
				artifactId,
				volumeId,
			});
			const home = volume.homeMachineId === machineId;
			if (volume.state === VolumeState.RESTORING && home) return true;
			if (
				home &&
				volume.state === VolumeState.READY &&
				volume.attachmentGeneration === backup.attachmentGeneration
			) {
				return false;
			}
			await this.operations.restoreTo(manager, volume, backup, machineId);
			return true;
		});
	}

	private lock(manager: EntityManager, volumeId: string): Promise<Volume> {
		return manager.findOneOrFail(
			Volume,
			{ id: volumeId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
	}
}
