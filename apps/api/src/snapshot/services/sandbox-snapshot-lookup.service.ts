/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { isValidUuid } from '../../common/utils/uuid.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { Snapshot } from '../entities/snapshot.entity';
import { SnapshotErrorCode } from '../enums/snapshot-error-code.enum';
import { SnapshotState } from '../enums/snapshot-state.enum';
import { SnapshotService } from './snapshot.service';

const PREPARING_SNAPSHOT_STATES: ReadonlySet<SnapshotState> = new Set([
	SnapshotState.PENDING,
	SnapshotState.PULLING,
	SnapshotState.BUILDING,
]);

export interface WorkloadImageSource {
	readonly snapshot: Snapshot | null;
	readonly ref: string;
}

@Injectable()
export class SandboxSnapshotLookupService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly snapshots: SnapshotService
	) {}

	async resolve(
		organizationId: string,
		requested: string | undefined
	): Promise<WorkloadImageSource> {
		const snapshotIdOrName = requested?.trim();
		if (snapshotIdOrName) {
			return this.activeSnapshot(organizationId, snapshotIdOrName);
		}
		const defaultSandboxImage = this.config.get('sandboxes.defaultImage');
		if (!defaultSandboxImage) {
			throw new BadRequestException(
				apiError(
					SnapshotErrorCode.REQUIRED,
					'No default sandbox image is configured. Set the snapshot of the sandbox and try again.'
				)
			);
		}
		return { snapshot: null, ref: defaultSandboxImage };
	}

	private async activeSnapshot(
		organizationId: string,
		snapshotIdOrName: string
	): Promise<WorkloadImageSource> {
		const snapshot =
			(await this.snapshots.findSnapshotByName(
				snapshotIdOrName,
				organizationId
			)) ?? (await this.snapshotById(organizationId, snapshotIdOrName));
		if (!snapshot) {
			throw new BadRequestException(
				apiError(
					SnapshotErrorCode.NOT_FOUND,
					`Snapshot ${snapshotIdOrName} was not found. Check the snapshot name, or create it on the Snapshots page first.`
				)
			);
		}
		if (PREPARING_SNAPSHOT_STATES.has(snapshot.state)) {
			throw new ConflictException(
				apiError(
					SnapshotErrorCode.NOT_READY,
					`Snapshot ${snapshotIdOrName} is still being prepared (${snapshot.state}). Try again in a few minutes.`
				)
			);
		}
		if (snapshot.state !== SnapshotState.ACTIVE) {
			throw new BadRequestException(
				apiError(
					SnapshotErrorCode.NOT_READY,
					`Snapshot ${snapshotIdOrName} is ${snapshot.state} and cannot be used. Choose an active snapshot.`
				)
			);
		}
		if (!snapshot.ref) {
			throw new BadRequestException(
				apiError(
					SnapshotErrorCode.NOT_READY,
					'The snapshot has no image yet. Wait for it to finish building, then try again.'
				)
			);
		}
		return { snapshot, ref: snapshot.ref };
	}

	private async snapshotById(
		organizationId: string,
		snapshotId: string
	): Promise<Snapshot | null> {
		if (!isValidUuid(snapshotId)) return null;
		const snapshot = await this.entityManager.findOne(Snapshot, {
			id: snapshotId,
			$or: [{ organizationId }, { general: true }],
		});
		if (!snapshot) return null;
		const named = await this.snapshots.findSnapshotByName(
			snapshot.name,
			organizationId
		);
		if (named?.id !== snapshot.id) {
			throw new ConflictException(
				apiError(
					SnapshotErrorCode.NAME_TAKEN,
					`Snapshot ${snapshotId} is named ${snapshot.name}, and that name refers to another snapshot in this organization. Rename one of them, then try again.`
				)
			);
		}
		return snapshot;
	}
}
