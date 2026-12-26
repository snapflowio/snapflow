/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { Machine } from '../../machine/entities/machine.entity';
import { RETIRED_MACHINE_STATES } from '../../machine/utils/machine-lock.util';
import { StaleVolumeCopy } from '../entities/stale-volume-copy.entity';
import type { Volume } from '../entities/volume.entity';
import { VolumeErrorCode } from '../enums/volume-error-code.enum';
import { VolumeState } from '../enums/volume-state.enum';
import { machinesKeepingCopies } from '../queries/kept-volume-copy.query';

export async function assertNoKeptCopy(
	manager: EntityManager,
	volumeId: string,
	machineId: string
): Promise<void> {
	const machineIds = await machinesKeepingCopies(manager, [volumeId]);
	if (machineIds.includes(machineId)) {
		throw new ConflictException(
			apiError(
				VolumeErrorCode.COPY_KEPT,
				'This machine still holds an older disk of the volume with newer data than the backup. Delete that disk first, or choose another machine.'
			)
		);
	}
}

const BACKUP_ONLY_STATES: readonly VolumeState[] = [
	VolumeState.RELEASED,
	VolumeState.RESTORE_FAILED,
];

export function isOnlyInBackup({ state }: Pick<Volume, 'state'>): boolean {
	return BACKUP_ONLY_STATES.includes(state);
}

export async function assertVolumesOnMachines(
	manager: EntityManager,
	volumes: readonly Pick<Volume, 'name' | 'state' | 'homeMachineId'>[]
): Promise<void> {
	const homes = volumes.flatMap(({ homeMachineId }) => homeMachineId ?? []);
	const retired = homes.length
		? await manager.findOne(
				Machine,
				{ id: { $in: homes }, state: { $in: [...RETIRED_MACHINE_STATES] } },
				{ fields: ['id'] }
			)
		: null;
	const stranded = volumes.find(
		(volume) =>
			isOnlyInBackup(volume) ||
			(retired !== null && volume.homeMachineId === retired.id)
	);
	if (!stranded) return;
	throw new ConflictException(
		apiError(
			VolumeErrorCode.NOT_READY,
			`The data of volume ${stranded.name} is only in its backup, because its machine was retired. Restore the volume, then try again.`
		)
	);
}

export async function changeVolumeHome(
	manager: EntityManager,
	volume: Volume,
	machineId: string | null,
	kept = false
): Promise<void> {
	const { id: volumeId, homeMachineId } = volume;
	if (machineId) {
		await assertNoKeptCopy(manager, volumeId, machineId);
		await manager.nativeDelete(StaleVolumeCopy, { volumeId, machineId });
	}
	if (homeMachineId && homeMachineId !== machineId) {
		manager.persist(
			manager.create(StaleVolumeCopy, {
				volumeId,
				machineId: homeMachineId,
				kept,
			})
		);
	}
	if (homeMachineId !== machineId) volume.attemptedSizeGiB = null;
	volume.homeMachineId = machineId;
}
