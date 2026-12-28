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
import { Injectable, type NotFoundException } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { BackupPurgeService } from '../../backup/services/backup-purge.service';
import { RecurringBackupService } from '../../backup/services/recurring-backup.service';
import { DeploymentService } from '../../deployment/services/deployment.service';
import { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import type { Service } from '../../service/entities/service.entity';
import { ServiceVolumeService } from '../../service/services/data/service-volume.service';
import { ServiceService } from '../../service/services/service.service';
import { buildAppName } from '../../service/utils/naming/app-name.util';
import { VOLUME_ARCHIVE_APP_NAME_BASE } from '../constants/volume-archive.constants';
import type {
	CreateVolumeArchiveDto,
	UpdateVolumeArchiveDto,
} from '../dto/volume-archive.dto';
import { VolumeArchive } from '../entities/volume-archive.entity';
import { VOLUME_ARCHIVE_ERRORS } from '../exceptions/volume-archive.exception';
import { VolumeArchiveRunService } from './volume-archive-run.service';

@Injectable()
export class VolumeArchiveService extends RecurringBackupService<VolumeArchive> {
	protected readonly entity = VolumeArchive;
	protected readonly runsOf = {
		ownerKind: DeploymentOwnerKind.VOLUME_ARCHIVE,
		kind: DeploymentKind.VOLUME_ARCHIVE,
	};

	constructor(
		entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly volumes: ServiceVolumeService,
		deployments: DeploymentService,
		runs: DeploymentRunService,
		purges: BackupPurgeService,
		archiveRuns: VolumeArchiveRunService
	) {
		super({ entityManager, services, deployments, runs, purges }, archiveRuns);
	}

	create(
		organizationId: string,
		serviceId: string,
		input: CreateVolumeArchiveDto
	): Promise<VolumeArchive> {
		return this.add(
			organizationId,
			serviceId,
			input.destinationId,
			async (manager, service) => {
				const archive = Object.assign(new VolumeArchive(), {
					...input,
					id: randomUUID(),
					organizationId,
					serviceId,
					appName: buildAppName(VOLUME_ARCHIVE_APP_NAME_BASE),
				});
				await this.assertArchivable(manager, service, archive);
				return archive;
			}
		);
	}

	update(
		organizationId: string,
		archiveId: string,
		input: UpdateVolumeArchiveDto
	): Promise<VolumeArchive> {
		return this.change(
			organizationId,
			archiveId,
			input,
			async (manager, archive) => {
				if (input.volumeName === undefined && input.turnOff === undefined) {
					return;
				}
				await this.assertArchivable(
					manager,
					await this.services.require(
						manager,
						organizationId,
						archive.serviceId
					),
					archive
				);
			}
		);
	}

	protected notFound(): NotFoundException {
		return VOLUME_ARCHIVE_ERRORS.notFound();
	}

	private async assertArchivable(
		manager: EntityManager,
		service: Service,
		{ volumeName, turnOff }: VolumeArchive
	): Promise<void> {
		if (service.kind === ServiceKind.DATABASE && !turnOff) {
			throw VOLUME_ARCHIVE_ERRORS.turnOffRequired();
		}
		await this.volumes.require(manager, service, volumeName);
	}
}
