/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
} from '@nestjs/common';
import { PlacementBillingCapacityService } from '../../billing/services/placement/placement-billing-capacity.service';
import { apiError } from '../../common/utils/error/api-error.util';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { machineRetired } from '../../machine/utils/machine-lock.util';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import { JobService } from '../../machine-job/services/job.service';
import { Service } from '../../service/entities/service.entity';
import { Volume } from '../entities/volume.entity';
import { VolumeErrorCode } from '../enums/volume-error-code.enum';
import { VolumeState } from '../enums/volume-state.enum';
import { recordResizeAttempt, settleDiskSize } from '../utils/volume-size.util';
import { VolumeRestorePlacementService } from './volume-restore-placement.service';

function inUse(message: string): ConflictException {
	return new ConflictException(apiError(VolumeErrorCode.IN_USE, message));
}

function assertGrowable(volume: Volume, targetSizeGiB: number): void {
	if (volume.state !== VolumeState.READY) {
		throw new ConflictException(
			apiError(
				VolumeErrorCode.NOT_READY,
				`Volume ${volume.id} is not ready yet. Wait until it is ready, then resize it.`
			)
		);
	}
	if (volume.activeAttachmentId === volume.id) {
		throw inUse(
			'A backup of the volume is running. Wait until it is finished, then resize the volume.'
		);
	}
	if (targetSizeGiB < volume.sizeGiB) {
		throw new BadRequestException(
			apiError(
				VolumeErrorCode.SHRINK_NOT_SUPPORTED,
				'Volumes cannot shrink. Request a size at least as large as the current size.'
			)
		);
	}
}

@Injectable()
export class VolumeResizeService {
	constructor(
		private readonly jobs: JobService,
		private readonly funding: PlacementBillingCapacityService,
		private readonly placement: VolumeRestorePlacementService
	) {}

	async resizeDetached(
		manager: EntityManager,
		volume: Volume,
		targetSizeGiB: number
	): Promise<void> {
		assertGrowable(volume, targetSizeGiB);
		if (volume.activeAttachmentId) {
			throw inUse(
				'The volume is attached. Detach it from the sandbox, then resize it. The data volume of a service grows from its storage settings.'
			);
		}
		if (await this.admit(manager, volume, targetSizeGiB)) {
			await this.start(manager, volume, targetSizeGiB);
		} else {
			volume.targetSizeGiB = null;
		}
	}

	async resizeOnRelease(
		manager: EntityManager,
		volume: Volume,
		targetSizeGiB: number
	): Promise<boolean> {
		if (!volume.activeAttachmentId) {
			await this.resizeDetached(manager, volume, targetSizeGiB);
			return false;
		}
		assertGrowable(volume, targetSizeGiB);
		const growing = await this.admit(manager, volume, targetSizeGiB);
		volume.targetSizeGiB = growing ? targetSizeGiB : null;
		return growing;
	}

	async dueOnRelease(
		manager: EntityManager,
		volume: Volume
	): Promise<{ machineId: string; targetSizeGiB: number } | null> {
		const { id, state, homeMachineId, targetSizeGiB } = volume;
		if (!targetSizeGiB || !homeMachineId || state !== VolumeState.READY) {
			return null;
		}
		if ((await manager.count(Service, { dataVolumeId: id })) === 0) {
			volume.targetSizeGiB = null;
			return null;
		}
		const reachable = await manager.findOne(
			Machine,
			{ id: homeMachineId, state: MachineState.READY },
			{ lockMode: LockMode.PESSIMISTIC_READ }
		);
		return reachable ? { machineId: homeMachineId, targetSizeGiB } : null;
	}

	async start(
		manager: EntityManager,
		volume: Volume,
		targetSizeGiB: number
	): Promise<void> {
		if (!volume.homeMachineId) {
			settleDiskSize(volume, targetSizeGiB);
			volume.targetSizeGiB = null;
			return;
		}
		recordResizeAttempt(volume, targetSizeGiB);
		await this.jobs.createJob(
			manager,
			JobType.RESIZE_VOLUME,
			volume.homeMachineId,
			ResourceType.VOLUME,
			volume.id,
			{ resizeVolume: { targetSizeGiB } }
		);
		volume.targetSizeGiB = targetSizeGiB;
		volume.state = VolumeState.RESIZING;
		volume.errorReason = null;
	}

	private async admit(
		manager: EntityManager,
		volume: Volume,
		targetSizeGiB: number
	): Promise<boolean> {
		const { id, organizationId, homeMachineId, sizeGiB } = volume;
		if (targetSizeGiB === sizeGiB) return false;
		if (!homeMachineId) return true;
		if (await machineRetired(manager, homeMachineId)) {
			throw new ConflictException(
				apiError(
					VolumeErrorCode.NOT_READY,
					`The machine that holds volume ${id} was retired. Restore the volume, then resize it.`
				)
			);
		}
		await this.placement.assertRoomToGrow(volume, homeMachineId, targetSizeGiB);
		if (organizationId) {
			await this.funding.assertVolumeFunded(manager, {
				organizationId,
				volumeId: id,
				machineId: homeMachineId,
				sizeGiB: targetSizeGiB,
			});
		}
		return true;
	}
}
