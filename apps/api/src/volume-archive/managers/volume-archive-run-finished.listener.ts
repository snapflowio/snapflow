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
import { Injectable } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { recordBackupSuccess } from '../../backup/utils/backup-outcome.util';
import {
	explainFailedRestore,
	runJob,
} from '../../backup/utils/run-failure.util';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { DeploymentEvents } from '../../deployment/constants/deployment-events.constants';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import type { DeploymentStatusChangedEvent } from '../../deployment/events/deployment-status-changed.event';
import { VOLUME_RESTORE_NOTE } from '../constants/volume-archive.constants';
import { VolumeArchive } from '../entities/volume-archive.entity';
import { VolumeArchiveNotifier } from '../services/volume-archive-notifier.service';

@Injectable()
export class VolumeArchiveRunFinishedListener {
	constructor(private readonly notifier: VolumeArchiveNotifier) {}

	@OnAsyncEvent({ event: DeploymentEvents.STATUS_CHANGED })
	async handleStatusChanged({
		manager,
		deployment,
	}: DeploymentStatusChangedEvent): Promise<void> {
		const { kind, status, volumeArchiveId } = deployment;
		if (status !== DeploymentStatus.DONE && status !== DeploymentStatus.ERROR) {
			return;
		}
		if (kind === DeploymentKind.VOLUME_ARCHIVE && volumeArchiveId) {
			await this.archiveFinished(manager, volumeArchiveId, deployment);
		}
		if (
			kind === DeploymentKind.VOLUME_RESTORE &&
			status === DeploymentStatus.ERROR
		) {
			explainFailedRestore(
				deployment,
				await runJob(manager, deployment),
				VOLUME_RESTORE_NOTE
			);
			await manager.flush();
		}
	}

	private async archiveFinished(
		manager: EntityManager,
		volumeArchiveId: string,
		deployment: Deployment
	): Promise<void> {
		const archive = await manager.findOne(
			VolumeArchive,
			{ id: volumeArchiveId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!archive) return;
		if (deployment.status === DeploymentStatus.DONE) {
			await recordBackupSuccess(manager, archive);
		}
		await this.notifier.notify(
			manager,
			archive,
			deployment,
			await runJob(manager, deployment)
		);
	}
}
