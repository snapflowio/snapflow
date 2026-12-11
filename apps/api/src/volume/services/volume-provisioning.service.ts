/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
	Logger,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { OrganizationService } from '../../organization/services/organization.service';
import { lockOrganizationAdmission } from '../../placement/utils/organization-admission.util';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { SandboxDesiredState } from '../../sandbox/enums/sandbox-desired-state.enum';
import {
	VOLUME_FILESYSTEM,
	VOLUME_LIMITS,
} from '../constants/volume.constants';
import type { CreateVolumeDto } from '../dto/create-volume.dto';
import { Volume } from '../entities/volume.entity';
import { VolumeErrorCode } from '../enums/volume-error-code.enum';
import { VolumeState } from '../enums/volume-state.enum';
import { VolumeNotFoundException } from '../exceptions/volume-not-found.exception';
import { VolumeManager } from '../managers/volume.manager';

@Injectable()
export class VolumeProvisioningService {
	private readonly logger = new Logger(VolumeProvisioningService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly organizations: OrganizationService,
		private readonly volumeManager: VolumeManager
	) {}

	async create(
		organizationId: string,
		createVolumeDto: CreateVolumeDto,
		manager: EntityManager
	): Promise<Volume> {
		await lockOrganizationAdmission(
			manager,
			this.organizations,
			organizationId
		);
		await this.organizations.assertActive(organizationId);
		const volumeCount = await manager.count(Volume, {
			organizationId,
			state: { $ne: VolumeState.DELETED },
		});
		if (volumeCount >= VOLUME_LIMITS.MAXIMUM_PER_ORGANIZATION) {
			throw new BadRequestException(
				apiError(
					VolumeErrorCode.LIMIT_REACHED,
					`An organization can have at most ${VOLUME_LIMITS.MAXIMUM_PER_ORGANIZATION} volumes. Delete a volume you no longer use, then try again.`
				)
			);
		}
		const volume = new Volume();

		volume.id = randomUUID();

		volume.name = createVolumeDto.name || volume.id;

		const existingVolume = await manager.findOne(Volume, {
			organizationId,
			name: volume.name,
			state: { $ne: VolumeState.DELETED },
		});

		if (existingVolume) {
			throw new BadRequestException(
				apiError(
					VolumeErrorCode.NAME_TAKEN,
					`A volume named ${volume.name} already exists. Choose another name.`
				)
			);
		}

		volume.organizationId = organizationId;
		volume.sizeGiB = createVolumeDto.sizeGiB;
		volume.backupEnabled = createVolumeDto.backupEnabled;
		volume.filesystem = VOLUME_FILESYSTEM;
		volume.generation = 1;
		volume.attachmentGeneration = 0;
		volume.state = VolumeState.READY;
		volume.createdAt = new Date();
		volume.updatedAt = volume.createdAt;

		manager.persist(volume);
		this.logger.debug(
			`Created volume ${volume.id} for organization ${organizationId}`
		);
		return volume;
	}

	async delete(volumeId: string): Promise<void> {
		await this.entityManager.transactional(
			async (manager) => {
				const volume = await manager.findOne(
					Volume,
					{ id: volumeId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);

				if (!volume) {
					throw new VolumeNotFoundException(volumeId);
				}

				if (
					volume.state !== VolumeState.READY &&
					volume.state !== VolumeState.ERROR
				) {
					throw new BadRequestException(
						apiError(
							VolumeErrorCode.NOT_READY,
							`The volume is busy and can only be deleted when it is ${VolumeState.READY} or ${VolumeState.ERROR}. Wait for its current operation to finish, then try again.`
						)
					);
				}

				const sandboxUsingVolume = await manager
					.createQueryBuilder(Sandbox, 'sandbox')
					.where({ organizationId: volume.organizationId })
					.andWhere('sandbox.volumes @> ?::jsonb', [
						JSON.stringify([{ volumeId }]),
					])
					.andWhere({ desiredState: { $ne: SandboxDesiredState.DESTROYED } })
					.select(['sandbox.id', 'sandbox.name'])
					.getSingleResult();

				if (sandboxUsingVolume) {
					throw new ConflictException(
						apiError(
							VolumeErrorCode.IN_USE,
							`The volume is used by sandbox ${sandboxUsingVolume.name}. Detach it from every sandbox, then delete it.`
						)
					);
				}

				if (volume.activeAttachmentId) {
					throw new ConflictException(
						apiError(
							VolumeErrorCode.IN_USE,
							'The volume is still attached to a sandbox that is shutting down. Wait for the sandbox to stop, then delete the volume.'
						)
					);
				}

				volume.state = VolumeState.PENDING_DELETE;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
		this.logger.debug(`Marked volume ${volumeId} for deletion`);
		await this.volumeManager.scheduleDeletion(volumeId);
	}
}
