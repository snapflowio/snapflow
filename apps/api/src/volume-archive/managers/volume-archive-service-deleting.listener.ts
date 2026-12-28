/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { BackupPurgeService } from '../../backup/services/backup-purge.service';
import { deleteServiceBackups } from '../../backup/utils/service-backups-deletion.util';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import { ServiceEvents } from '../../service/constants/service-events.constants';
import type { ServiceDeletingEvent } from '../../service/events/service-deleting.event';
import { VolumeArchive } from '../entities/volume-archive.entity';

@Injectable()
export class VolumeArchiveServiceDeletingListener {
	constructor(
		private readonly runs: DeploymentRunService,
		private readonly purges: BackupPurgeService
	) {}

	@OnAsyncEvent({ event: ServiceEvents.DELETING })
	handleServiceDeleting(event: ServiceDeletingEvent): Promise<void> {
		return deleteServiceBackups(event, {
			entity: VolumeArchive,
			ownerKind: DeploymentOwnerKind.VOLUME_ARCHIVE,
			runs: this.runs,
			purges: this.purges,
		});
	}
}
