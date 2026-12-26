/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	backupFileKeyField,
	backupNameField,
	backupVolumeNameField,
} from '@snapflow/schemas/backup/schemas/backup-fields.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	backupListShape,
	createRecurringBackupShape,
	destinationFileShape,
	recurringBackupShape,
	toBackupListFields,
	toRecurringBackupDto,
	updateRecurringBackupShape,
} from '../../backup/dto/backup.dto';
import type { BackupListEntry } from '../../backup/types/recurring-backup.types';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { flag } from '../../common/dto/fields/boolean.field';
import type { VolumeArchive } from '../entities/volume-archive.entity';

const turnOff = flag(
	'Stop the containers while the files are copied, for a consistent backup. Required for databases'
);

export const volumeArchiveSchema = contract(
	'VolumeArchive',
	z.object({
		...recurringBackupShape,
		name: z.string().meta({ example: 'Nightly uploads' }),
		volumeName: z.string().meta({ example: 'data' }),
		turnOff,
	})
);

export type VolumeArchiveDto = z.input<typeof volumeArchiveSchema>;

export function toVolumeArchiveDto(archive: VolumeArchive): VolumeArchiveDto {
	return {
		...toRecurringBackupDto(archive),
		name: archive.name,
		volumeName: archive.volumeName,
		turnOff: archive.turnOff,
	};
}

export const volumeArchiveListItemSchema = contract(
	'VolumeArchiveListItem',
	volumeArchiveSchema.extend(backupListShape)
);

export const volumeArchivePageSchema = cursorPage(
	'VolumeArchivePage',
	volumeArchiveListItemSchema
);

export type VolumeArchivePageDto = z.input<typeof volumeArchivePageSchema>;

export function toVolumeArchiveListItemDto({
	backup,
	details,
}: BackupListEntry<VolumeArchive>): z.input<
	typeof volumeArchiveListItemSchema
> {
	return { ...toVolumeArchiveDto(backup), ...toBackupListFields(details) };
}

export const createVolumeArchiveSchema = contract(
	'CreateVolumeArchive',
	z.strictObject({
		...createRecurringBackupShape,
		name: backupNameField,
		volumeName: backupVolumeNameField,
		turnOff: turnOff.default(false),
	})
);

export type CreateVolumeArchiveDto = z.output<typeof createVolumeArchiveSchema>;

export const updateVolumeArchiveSchema = contract(
	'UpdateVolumeArchive',
	z
		.strictObject({
			...updateRecurringBackupShape,
			name: backupNameField,
			volumeName: backupVolumeNameField,
			turnOff,
		})
		.partial()
);

export type UpdateVolumeArchiveDto = z.output<typeof updateVolumeArchiveSchema>;

export const restoreVolumeArchiveSchema = contract(
	'RestoreVolumeArchive',
	z.strictObject({
		file: backupFileKeyField,
		volumeName: backupVolumeNameField.optional(),
	})
);

export type RestoreVolumeArchiveDto = z.output<
	typeof restoreVolumeArchiveSchema
>;

export const restoreServiceVolumeSchema = contract(
	'RestoreServiceVolume',
	z.strictObject({ ...destinationFileShape, volumeName: backupVolumeNameField })
);

export type RestoreServiceVolumeDto = z.output<
	typeof restoreServiceVolumeSchema
>;
