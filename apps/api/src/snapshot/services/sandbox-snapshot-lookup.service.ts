/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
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

const PREPARING_SNAPSHOT_STATES: ReadonlySet<SnapshotState> = new Set([
	SnapshotState.PENDING,
	SnapshotState.PULLING,
	SnapshotState.BUILDING,
]);

export interface SandboxImageSource {
	readonly snapshot: Snapshot | null;
	readonly ref: string;
}

@Injectable()
export class SandboxSnapshotLookupService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService
	) {}

	async resolve(
		organizationId: string,
		requested: string | undefined
	): Promise<SandboxImageSource> {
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
	): Promise<SandboxImageSource> {
		const where: FilterQuery<Snapshot>[] = [
			{ organizationId, name: snapshotIdOrName },
			{ general: true, name: snapshotIdOrName },
		];
		if (isValidUuid(snapshotIdOrName)) {
			where.push(
				{ organizationId, id: snapshotIdOrName },
				{ general: true, id: snapshotIdOrName }
			);
		}
		const snapshots = await this.entityManager.find(Snapshot, where);
		const snapshot =
			snapshots.find(({ state }) => state === SnapshotState.ACTIVE) ??
			snapshots[0];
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
}
