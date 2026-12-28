/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { queryBoolean } from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import {
	nullableTimestamp,
	TIMESTAMP_EXAMPLE,
} from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrUndefined } from '../../common/utils/time.util';
import type { Volume } from '../entities/volume.entity';
import { volumeBackupStateSchema } from '../enums/volume-backup-state.enum';
import { VolumeState, volumeStateSchema } from '../enums/volume-state.enum';
import { volumeDatabaseDataSchema } from '../schemas/volume-database-data.schema';
import { volumeBackupEnabled } from './fields/volume-backup-enabled.field';

export const volumeSchema = contract(
	'Volume',
	z.object({
		id: z.string().meta({ description: 'Volume ID', example: 'vol-12345678' }),
		name: z.string().meta({ description: 'Volume name', example: 'my-volume' }),
		sizeGiB: z
			.int()
			.meta({ description: 'Persistent block volume size in GiB' }),
		targetSizeGiB: z.int().nullable().meta({
			description:
				'Size in GiB the volume is growing to, or grows to when its service is deployed again; null while no growth is requested',
		}),
		filesystem: z.string().meta({
			description: 'Filesystem stored on the volume',
			example: 'ext4',
		}),
		generation: z
			.int()
			.meta({ description: 'Current durable data generation' }),
		backupArtifactId: z
			.string()
			.optional()
			.meta({ description: 'Latest completed portable backup artifact ID' }),
		backupGeneration: z
			.int()
			.optional()
			.meta({ description: 'Latest completed portable backup generation' }),
		backupState: volumeBackupStateSchema.meta({
			description: 'Portable volume backup state',
		}),
		lastBackupAt: z.iso
			.datetime()
			.optional()
			.meta({ description: 'Latest successful portable backup timestamp' }),
		backupErrorReason: z.string().nullable().optional().meta({
			description:
				'Why the latest portable backup failed; empty after a successful backup',
			example: 'The machine does not have enough free disk space',
		}),
		backupRetryAt: nullableTimestamp.optional().meta({
			description: 'When a failed portable backup is tried again',
			example: TIMESTAMP_EXAMPLE,
		}),
		backupEnabled: volumeBackupEnabled,
		backupPausesWrites: z.boolean().meta({
			description:
				'Whether every backup pauses the writes of the workload while the whole volume is read, because the filesystem of the machine has no copy-on-write clones',
		}),
		keepsOldDisk: z.boolean().meta({
			description:
				'Whether a machine the volume left still holds its old disk, because that disk has newer data than the backup the volume was restored from. Delete it with DELETE /volumes/{volumeId}/old-disk',
		}),
		databaseData: volumeDatabaseDataSchema.nullable().meta({
			description:
				'Database engine that last ran on the data of the volume; while the volume is detached, a database of the same engine can use it. Null when no database has started on it',
		}),
		organizationId: z.string().nullable().meta({
			description: 'Owner organization ID',
			example: '123e4567-e89b-12d3-a456-426614174000',
		}),
		state: volumeStateSchema.meta({
			description: 'Volume state',
			example: VolumeState.READY,
		}),
		createdAt: z.iso
			.datetime()
			.meta({ description: 'Creation timestamp', example: TIMESTAMP_EXAMPLE }),
		updatedAt: z.iso.datetime().meta({
			description: 'Last update timestamp',
			example: TIMESTAMP_EXAMPLE,
		}),
		lastUsedAt: nullableTimestamp
			.optional()
			.meta({ description: 'Last used timestamp', example: TIMESTAMP_EXAMPLE }),
		errorReason: z.string().nullable().optional().meta({
			description: 'The error reason of the volume',
			example: 'Error processing volume',
		}),
	})
);

export type VolumeDto = z.input<typeof volumeSchema>;

export function toVolumeDto(volume: Volume): VolumeDto {
	return {
		id: volume.id,
		name: volume.name,
		sizeGiB: volume.sizeGiB,
		targetSizeGiB: volume.targetSizeGiB ?? null,
		filesystem: volume.filesystem,
		generation: volume.generation,
		backupArtifactId: volume.backupArtifactId ?? undefined,
		backupGeneration: volume.backupGeneration ?? undefined,
		backupState: volume.backupState,
		lastBackupAt: toIsoStringOrUndefined(volume.lastBackupAt),
		backupErrorReason: volume.backupErrorReason ?? undefined,
		backupRetryAt: toIsoStringOrUndefined(volume.backupRetryAt),
		backupEnabled: volume.backupEnabled,
		backupPausesWrites: volume.backupPausesWrites,
		keepsOldDisk: volume.keepsOldDisk,
		databaseData: volume.databaseData,
		organizationId: volume.organizationId,
		state: volume.state,
		createdAt: volume.createdAt.toISOString(),
		updatedAt: volume.updatedAt.toISOString(),
		lastUsedAt: toIsoStringOrUndefined(volume.lastUsedAt),
		errorReason: volume.errorReason ?? undefined,
	};
}

export const listVolumesQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	includeDeleted: queryBoolean().meta({
		description: 'Include deleted volumes in the response',
	}),
});

export type ListVolumesQueryDto = z.output<typeof listVolumesQuerySchema>;

export const volumePageSchema = cursorPage('VolumePage', volumeSchema);

export type VolumePageDto = z.input<typeof volumePageSchema>;
