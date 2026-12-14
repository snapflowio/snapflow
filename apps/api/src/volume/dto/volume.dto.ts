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
import { volumeBackupEnabled } from './fields/volume-backup-enabled.field';

export const volumeSchema = contract(
	'Volume',
	z.object({
		id: z.string().meta({ description: 'Volume ID', example: 'vol-12345678' }),
		name: z.string().meta({ description: 'Volume name', example: 'my-volume' }),
		sizeGiB: z
			.int()
			.meta({ description: 'Persistent block volume size in GiB' }),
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
		backupEnabled: volumeBackupEnabled,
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
		filesystem: volume.filesystem,
		generation: volume.generation,
		backupArtifactId: volume.backupArtifactId ?? undefined,
		backupGeneration: volume.backupGeneration ?? undefined,
		backupState: volume.backupState,
		lastBackupAt: toIsoStringOrUndefined(volume.lastBackupAt),
		backupEnabled: volume.backupEnabled,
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
