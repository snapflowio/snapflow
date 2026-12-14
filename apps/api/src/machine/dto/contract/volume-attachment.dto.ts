/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { httpProtocolUrl } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { positiveInteger } from '../../../common/dto/fields/number.field';
import { VOLUME_FILESYSTEM } from '../../../volume/constants/volume.constants';
import {
	dataKey,
	nonBlankString,
	requireUnique,
	uint64,
} from '../fields/machine-contract.field';

export const volumeBackupObjectSchema = contract(
	'VolumeBackupObject',
	z.object({
		artifactId: z.uuid(),
		downloadUrl: httpProtocolUrl,
		dataKey,
	})
);

export type VolumeBackupObject = z.input<typeof volumeBackupObjectSchema>;

export const restoreVolumeBackupSchema = contract(
	'RestoreVolumeBackup',
	z
		.object({
			manifest: volumeBackupObjectSchema,
			packs: z.array(volumeBackupObjectSchema),
			expectedVolumeSizeBytes: uint64.positive(),
		})
		.superRefine((backup, context) =>
			requireUnique(context, backup.packs, (pack) => pack.artifactId, 'packs')
		)
);

export type RestoreVolumeBackup = z.input<typeof restoreVolumeBackupSchema>;

export const volumeFilesystemSchema = z.literal(VOLUME_FILESYSTEM);

export const volumeAttachmentSchema = contract(
	'VolumeAttachment',
	z.object({
		volumeId: z.uuid(),
		name: nonBlankString,
		sizeGiB: positiveInteger,
		filesystem: volumeFilesystemSchema,
		mountPath: nonBlankString,
		subpath: z.string().optional(),
		generation: positiveInteger,
		fencingToken: z.uuid(),
	})
);

export type VolumeAttachment = z.input<typeof volumeAttachmentSchema>;
