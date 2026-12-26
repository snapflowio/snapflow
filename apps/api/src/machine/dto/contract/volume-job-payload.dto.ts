/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { httpProtocolUrl } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { positiveInteger } from '../../../common/dto/fields/number.field';
import { dataKey, nonBlankString } from '../fields/machine-contract.field';
import { registrySchema } from './registry.dto';
import {
	restoreVolumeBackupSchema,
	volumeBackupObjectSchema,
	volumeFilesystemSchema,
} from './volume-attachment.dto';

export const objectStorageUploadSchema = contract(
	'ObjectStorageUpload',
	z.object({
		endpoint: httpProtocolUrl,
		region: nonBlankString,
		bucket: nonBlankString,
		key: nonBlankString,
		contentType: z.string(),
		accessKeyId: nonBlankString,
		secretAccessKey: nonBlankString,
		sessionToken: nonBlankString,
		expiresAt: offsetDateTime,
	})
);

export type ObjectStorageUpload = z.input<typeof objectStorageUploadSchema>;

export const volumeBackupRequestSchema = contract(
	'VolumeBackupRequest',
	z.object({
		volumeId: z.uuid(),
		artifactId: z.uuid(),
		packUpload: objectStorageUploadSchema,
		manifestUploadUrl: httpProtocolUrl,
		dataKey,
		attachmentGeneration: positiveInteger,
		fencingToken: z.uuid(),
		backupGeneration: positiveInteger,
		base: volumeBackupObjectSchema.optional(),
	})
);

export type VolumeBackupRequest = z.input<typeof volumeBackupRequestSchema>;

export const createWorkloadBackupPayloadSchema = contract(
	'CreateWorkloadBackupPayload',
	z.object({
		registry: registrySchema,
		snapshot: nonBlankString,
		volumeBackups: z.array(volumeBackupRequestSchema),
		assignmentGeneration: positiveInteger,
	})
);

export type CreateWorkloadBackupPayload = z.input<
	typeof createWorkloadBackupPayloadSchema
>;

export const backupVolumesPayloadSchema = contract(
	'BackupVolumesPayload',
	z.object({
		volumeBackups: z.array(volumeBackupRequestSchema).min(1),
		assignmentGeneration: positiveInteger,
	})
);

export type BackupVolumesPayload = z.input<typeof backupVolumesPayloadSchema>;

export const backupDetachedVolumePayloadSchema = contract(
	'BackupDetachedVolumePayload',
	z.object({ volumeBackup: volumeBackupRequestSchema })
);

export type BackupDetachedVolumePayload = z.input<
	typeof backupDetachedVolumePayloadSchema
>;

export const resizeVolumePayloadSchema = contract(
	'ResizeVolumePayload',
	z.object({ targetSizeGiB: positiveInteger })
);

export type ResizeVolumePayload = z.input<typeof resizeVolumePayloadSchema>;

export const restoreVolumePayloadSchema = contract(
	'RestoreVolumePayload',
	z.object({
		sizeGiB: positiveInteger,
		filesystem: volumeFilesystemSchema,
		backupGeneration: positiveInteger,
		backup: restoreVolumeBackupSchema,
	})
);

export type RestoreVolumePayload = z.input<typeof restoreVolumePayloadSchema>;

export const jobTransfersSchema = contract(
	'JobTransfers',
	z
		.object({
			renewAfterSeconds: positiveInteger.meta({
				description:
					'Ask for the next renewal once this many seconds have passed',
			}),
			volumeBackups: z.array(volumeBackupRequestSchema).optional(),
			restoreBackup: restoreVolumeBackupSchema.optional(),
		})
		.meta({
			description:
				'Fresh object storage access for the transfers of a running job, matched to its payload by artifact ID',
		})
);

export type JobTransfers = z.input<typeof jobTransfersSchema>;
