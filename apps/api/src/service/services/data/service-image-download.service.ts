/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { pollUntil } from '../../../common/utils/concurrency/poll-until.util';
import { MachineSnapshotTargetReason } from '../../../machine/enums/machine-snapshot-target-reason.enum';
import { MachineSnapshotTargetService } from '../../../machine/services/desired-state/machine-snapshot-target.service';
import { SnapshotMachine } from '../../../snapshot/entities/snapshot-machine.entity';
import { SnapshotMachineState } from '../../../snapshot/enums/snapshot-machine-state.enum';
import {
	SERVICE_IMAGE_DOWNLOAD_SILENCE_SECONDS,
	SERVICE_ROLLOUT_POLL_MILLISECONDS,
} from '../../constants/service.constants';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';

export interface ServiceImageDownload {
	machineId: string;
	image: string;
	registryId: string | null;
}

@Injectable()
export class ServiceImageDownloadService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly targets: MachineSnapshotTargetService
	) {}

	async missing(
		machineId: string,
		images: readonly string[]
	): Promise<string[]> {
		const held = await this.entityManager.fork().find(
			SnapshotMachine,
			{
				machineId,
				snapshotRef: { $in: [...images] },
				state: SnapshotMachineState.PRESENT,
			},
			{ fields: ['snapshotRef'] }
		);
		const heldRefs = new Set(held.map(({ snapshotRef }) => snapshotRef));
		return images.filter((image) => !heldRefs.has(image));
	}

	async download(
		{ machineId, image, registryId }: ServiceImageDownload,
		signal: AbortSignal
	): Promise<void> {
		const target = {
			machineId,
			snapshotRef: image,
			reason: MachineSnapshotTargetReason.ROLLOUT,
			requestId: randomUUID(),
		};
		const manager = this.entityManager.fork();
		await manager.transactional(async (transaction) => {
			await transaction.nativeDelete(SnapshotMachine, {
				machineId,
				snapshotRef: image,
				state: SnapshotMachineState.FAILED,
			});
			await this.targets.add(transaction, { ...target, registryId });
		});
		try {
			await this.waitHeld(machineId, image, signal);
		} finally {
			await manager.transactional((transaction) =>
				this.targets.remove(transaction, target)
			);
		}
	}

	private async waitHeld(
		machineId: string,
		image: string,
		signal: AbortSignal
	): Promise<void> {
		let reportedAt = 0;
		const held = await pollUntil(
			async (restartTimeout) => {
				const observed = await this.entityManager
					.fork()
					.findOne(SnapshotMachine, { machineId, snapshotRef: image });
				if (observed?.state === SnapshotMachineState.FAILED) {
					throw SERVICE_ERRORS.imageNotDownloaded(
						image,
						observed.errorReason ?? observed.state
					);
				}
				if (observed?.state === SnapshotMachineState.PRESENT) return true;
				const observedAt = observed?.observedAt.getTime() ?? 0;
				if (observedAt > reportedAt) {
					reportedAt = observedAt;
					restartTimeout();
				}
				return null;
			},
			{
				timeoutMilliseconds:
					SERVICE_IMAGE_DOWNLOAD_SILENCE_SECONDS * MILLISECONDS_PER_SECOND,
				intervalMilliseconds: SERVICE_ROLLOUT_POLL_MILLISECONDS,
				signal,
			}
		);
		if (!held) {
			throw SERVICE_ERRORS.imageNotDownloaded(
				image,
				`the machine has not reported the download for ${SERVICE_IMAGE_DOWNLOAD_SILENCE_SECONDS} seconds`
			);
		}
	}
}
