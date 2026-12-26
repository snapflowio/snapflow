/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { JobPayload } from '../../../machine/dto/contract/job-payload.dto';
import type { JobTransfers } from '../../../machine/dto/contract/volume-job-payload.dto';
import { VOLUME_TRANSFER_RENEW_AFTER_SECONDS } from '../../../object-storage/constants/object-storage-credential.constants';
import { VolumeBackupCredentialService } from '../../../volume/services/volume-backup-credential.service';
import type { Job } from '../../entities/job.entity';
import type { JobRegistrySources } from '../../schemas/job-registry-sources.schema';
import type {
	StoredJobMember,
	VolumeBackupReference,
} from '../../types/stored-job-payload.types';
import { JobRegistryCredentialService } from './job-registry-credential.service';

@Injectable()
export class JobVolumeCredentialService {
	constructor(
		private readonly volumeBackups: VolumeBackupCredentialService,
		private readonly registries: JobRegistryCredentialService
	) {}

	async createWorkloadBackup(
		job: Job,
		payload: StoredJobMember<'createWorkloadBackup'>,
		sources: JobRegistrySources | undefined
	): Promise<JobPayload> {
		const [registry, volumeBackups] = await Promise.all([
			this.registries.createWorkloadBackup(job, payload, sources),
			this.volumeBackups.backupRequests(payload.volumeBackups),
		]);
		return { createWorkloadBackup: { ...payload, registry, volumeBackups } };
	}

	async backupVolumes(
		payload: StoredJobMember<'backupVolumes'>
	): Promise<JobPayload> {
		return {
			backupVolumes: {
				...payload,
				volumeBackups: await this.volumeBackups.backupRequests(
					payload.volumeBackups
				),
			},
		};
	}

	async backupDetachedVolume(
		payload: StoredJobMember<'backupDetachedVolume'>
	): Promise<JobPayload> {
		const [volumeBackup] = await this.volumeBackups.backupRequests([
			payload.volumeBackup,
		]);
		return { backupDetachedVolume: { volumeBackup } };
	}

	async restoreVolume(
		job: Job,
		payload: StoredJobMember<'restoreVolume'>
	): Promise<JobPayload> {
		return {
			restoreVolume: {
				...payload,
				backup: await this.volumeBackups.restoreBackup(
					job.resourceId,
					payload.backup
				),
			},
		};
	}

	async renewedBackups(
		references: readonly VolumeBackupReference[]
	): Promise<JobTransfers> {
		return {
			renewAfterSeconds: VOLUME_TRANSFER_RENEW_AFTER_SECONDS,
			volumeBackups: await this.volumeBackups.renewedBackupRequests(references),
		};
	}

	async renewedRestore(
		job: Job,
		payload: StoredJobMember<'restoreVolume'>
	): Promise<JobTransfers> {
		return {
			renewAfterSeconds: VOLUME_TRANSFER_RENEW_AFTER_SECONDS,
			restoreBackup: await this.volumeBackups.restoreBackup(
				job.resourceId,
				payload.backup
			),
		};
	}
}
