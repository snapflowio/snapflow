/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { VolumeCheckpointService } from '../../../volume/services/volume-checkpoint.service';
import { SERVICE_ROLLOUT_LOG } from '../../constants/service.constants';
import type { ServiceRollout } from '../../entities/service-rollout.entity';
import { DataMoveSource } from '../../enums/data-move-source.enum';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import { ServiceRolloutRecordService } from '../rollout/service-rollout-record.service';
import type { DataMove } from './service-data-volume.service';

const LATEST_BACKUP_LOG = {
	[DataMoveSource.LOST]: SERVICE_ROLLOUT_LOG.usingLatestBackup,
	[DataMoveSource.UNFINISHED]: SERVICE_ROLLOUT_LOG.copyingDataAgain,
	[DataMoveSource.RELEASED]: SERVICE_ROLLOUT_LOG.usingReleasedBackup,
} as const;

interface CheckpointRun {
	signal: AbortSignal;
	log(lines: readonly string[]): Promise<void>;
}

@Injectable()
export class ServiceDataCheckpointService {
	constructor(
		private readonly volumes: VolumeCheckpointService,
		private readonly records: ServiceRolloutRecordService
	) {}

	async save(
		record: ServiceRollout,
		volumeId: string,
		{ signal, log }: CheckpointRun
	): Promise<void> {
		const dataBackupArtifactId =
			record.dataBackupArtifactId ?? (await this.volumes.create(volumeId));
		if (!dataBackupArtifactId) return;
		await this.records.advance(record, { dataBackupArtifactId });
		await this.volumes.awaitCreated(dataBackupArtifactId, signal);
		await log([SERVICE_ROLLOUT_LOG.dataSaved]);
	}

	async move(
		record: ServiceRollout,
		{ volume, source }: DataMove,
		machineId: string,
		run: CheckpointRun
	): Promise<void> {
		if (source === DataMoveSource.LIVE) {
			await this.volumes.awaitIdle(volume.id, run.signal);
			await run.log([SERVICE_ROLLOUT_LOG.savingDataToMove]);
			await this.save(record, volume.id, run);
		} else {
			await this.useLatest(record, volume, LATEST_BACKUP_LOG[source], run);
		}
		const { dataBackupArtifactId } = record;
		if (!dataBackupArtifactId) return;
		await run.log([SERVICE_ROLLOUT_LOG.movingData(machineId)]);
		await this.volumes.restore(
			volume.id,
			dataBackupArtifactId,
			machineId,
			run.signal
		);
		await this.awaitReady(volume.id, run);
		await run.log([SERVICE_ROLLOUT_LOG.dataMoved]);
	}

	awaitReady(
		volumeId: string,
		{ signal }: Pick<CheckpointRun, 'signal'>
	): Promise<void> {
		return this.volumes.awaitReady(volumeId, signal);
	}

	private async useLatest(
		record: ServiceRollout,
		{ id, backupArtifactId }: DataMove['volume'],
		announce: (completedAt: Date | null) => string,
		{ log }: CheckpointRun
	): Promise<void> {
		if (!backupArtifactId) throw SERVICE_ERRORS.dataNotBackedUp();
		const completedAt = await this.volumes.completedAt(id, backupArtifactId);
		await this.records.advance(record, {
			dataBackupArtifactId: backupArtifactId,
		});
		await log([announce(completedAt)]);
	}

	async restore(
		record: ServiceRollout,
		volumeId: string,
		machineId: string,
		{ signal, log }: CheckpointRun
	): Promise<void> {
		const { dataBackupArtifactId } = record;
		if (!dataBackupArtifactId) return;
		if (
			await this.volumes.restore(
				volumeId,
				dataBackupArtifactId,
				machineId,
				signal
			)
		) {
			await log([SERVICE_ROLLOUT_LOG.restoringData]);
			await this.awaitReady(volumeId, { signal });
			await log([SERVICE_ROLLOUT_LOG.dataRestored]);
		}
		await this.records.advance(record, { dataBackupArtifactId: null });
	}
}
