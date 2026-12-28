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
import { Injectable, Logger } from '@nestjs/common';
import { FUNDING_POLICY } from '../../../billing/constants/funding.constants';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addDays } from '../../../common/utils/time.util';
import { Service } from '../../../service/entities/service.entity';
import { IDLE_VOLUME_STATES } from '../../../volume/constants/volume.constants';
import { Volume } from '../../../volume/entities/volume.entity';
import { VolumeState } from '../../../volume/enums/volume-state.enum';
import { VolumeManager } from '../../../volume/managers/volume.manager';
import { releasableVolumes } from '../../../volume/queries/unfunded-volume.query';
import { WorkloadIdlePolicyManager } from '../../managers/workload-idle-policy.manager';

@Injectable()
export class UnfundedDiskReleaseService {
	private readonly logger = new Logger(UnfundedDiskReleaseService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly idlePolicy: WorkloadIdlePolicyManager,
		private readonly volumes: VolumeManager
	) {}

	async release(
		organizationId: string,
		releaseAt: Date,
		now: Date
	): Promise<void> {
		const volumes = await releasableVolumes(
			this.entityManager.fork(),
			organizationId
		);
		const held = this.held(volumes, organizationId, releaseAt, now);
		await this.idlePolicy.releaseStoppedRentedDisks(organizationId, held);
		for (const { id } of volumes) {
			if (held.has(id)) continue;
			try {
				await this.releaseVolume(id);
			} catch (error) {
				this.logger.warn(
					`Volume ${id} of unfunded organization ${organizationId} is not releasable yet: ${errorMessage(error)}`
				);
			}
		}
	}

	private held(
		volumes: Awaited<ReturnType<typeof releasableVolumes>>,
		organizationId: string,
		releaseAt: Date,
		now: Date
	): ReadonlySet<string> {
		const awaiting = volumes
			.filter(({ awaitsFinalBackup }) => awaitsFinalBackup)
			.map(({ id }) => id);
		if (awaiting.length === 0) return new Set();
		const holdUntil = addDays(releaseAt, FUNDING_POLICY.finalBackupHoldDays);
		const ids = awaiting.join(', ');
		if (now < holdUntil) {
			this.logger.warn(
				`Volumes ${ids} of unfunded organization ${organizationId} wait for their final backup until ${holdUntil.toISOString()}`
			);
			return new Set(awaiting);
		}
		this.logger.error(
			`Volumes ${ids} of unfunded organization ${organizationId} are released without a final backup`
		);
		return new Set();
	}

	private async releaseVolume(volumeId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const lock = { lockMode: LockMode.PESSIMISTIC_WRITE } as const;
			const service = await manager.findOne(
				Service,
				{ dataVolumeId: volumeId },
				lock
			);
			const volume = await manager.findOneOrFail(
				Volume,
				{ id: volumeId },
				lock
			);
			if (
				volume.activeAttachmentId ||
				!IDLE_VOLUME_STATES.includes(volume.state)
			) {
				return;
			}
			if (volume.backupArtifactId) {
				await this.volumes.releaseDisk(manager, volume);
				return;
			}
			if (service) service.dataVolumeId = null;
			volume.state = VolumeState.PENDING_DELETE;
		});
	}
}
