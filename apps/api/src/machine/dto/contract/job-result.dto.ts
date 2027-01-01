/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	nonnegativeInteger,
	positiveInteger,
} from '../../../common/dto/fields/number.field';
import { OBJECT_MULTIPART } from '../../../object-storage/constants/object-storage.constants';
import { sha256Hex } from '../../../usage/schemas/machine-usage-envelope.schema';
import { exactlyOneOf, uint64 } from '../fields/machine-contract.field';
import { benchmarkMachineResultSchema } from './benchmark-result.dto';
import { freeDiskSpaceResultSchema } from './free-disk-space.dto';
import { machineQualificationEvidenceEnvelopeSchema } from './machine-qualification.dto';
import { prepareComposeResultSchema } from './prepare-compose.dto';
import { snapshotInfoResultSchema } from './snapshot-info-result.dto';

const PROCESS_EXIT_CODE_MAXIMUM = 255;

const sizeGB = z.number().nonnegative();

export const snapshotDigestResultSchema = contract(
	'SnapshotDigestResult',
	z.strictObject({ hash: sha256Hex, sizeGB })
);

export const snapshotWorkloadResultSchema = contract(
	'SnapshotWorkloadResult',
	z.strictObject({
		ref: z.string(),
		hash: sha256Hex.optional(),
		sizeGB,
	})
);

export type SnapshotWorkloadResult = z.output<
	typeof snapshotWorkloadResultSchema
>;

export const volumeBackupResultSchema = contract(
	'VolumeBackupResult',
	z.strictObject({
		volumeId: z.uuid(),
		artifactId: z.uuid(),
		backupGeneration: positiveInteger,
		volumeSizeBytes: uint64.positive(),
		packSizeBytes: uint64,
		manifestSizeBytes: uint64.positive(),
		changedBytes: uint64,
		referencedArtifactIds: z.array(z.uuid()),
		hostMounted: z.boolean().default(false).meta({
			description:
				'Whether the kernel of the machine mounted the disk while the workload wrote it, as with container isolation',
		}),
	})
);

export type VolumeBackupResult = z.output<typeof volumeBackupResultSchema>;

export const createWorkloadBackupResultSchema = contract(
	'CreateWorkloadBackupResult',
	z.strictObject({
		volumeBackups: z.array(volumeBackupResultSchema),
		backupSizeBytes: uint64,
	})
);

export const backupVolumesResultSchema = contract(
	'BackupVolumesResult',
	z.strictObject({ volumeBackups: z.array(volumeBackupResultSchema) })
);

export const runCommandResultSchema = contract(
	'RunCommandResult',
	z.strictObject({
		exitCode: nonnegativeInteger.max(PROCESS_EXIT_CODE_MAXIMUM),
	})
);

export const jobObjectPartSchema = contract(
	'JobObjectPart',
	z.strictObject({ partNumber: positiveInteger, etag: z.string().min(1) })
);

export const jobObjectResultSchema = contract(
	'JobObjectResult',
	z.strictObject({
		sizeBytes: uint64,
		sha256: sha256Hex,
		parts: z
			.array(jobObjectPartSchema)
			.min(1)
			.max(OBJECT_MULTIPART.MAXIMUM_PARTS),
	})
);

export type JobObjectResult = z.output<typeof jobObjectResultSchema>;

const jobResultFields = {
	createWorkloadBackup: createWorkloadBackupResultSchema.optional(),
	backupVolumes: backupVolumesResultSchema.optional(),
	backupDetachedVolume: backupVolumesResultSchema.optional(),
	buildImage: snapshotInfoResultSchema.optional(),
	prepareCompose: prepareComposeResultSchema.optional(),
	publishSnapshot: snapshotInfoResultSchema.optional(),
	inspectSnapshot: snapshotDigestResultSchema.optional(),
	snapshotWorkload: snapshotWorkloadResultSchema.optional(),
	qualifyMachine: machineQualificationEvidenceEnvelopeSchema.optional(),
	benchmarkMachine: benchmarkMachineResultSchema.optional(),
	freeDiskSpace: freeDiskSpaceResultSchema.optional(),
	runCommand: runCommandResultSchema.optional(),
	execToObject: jobObjectResultSchema.optional(),
	archiveToObject: jobObjectResultSchema.optional(),
};

export const jobResultSchema = contract(
	'JobResult',
	z
		.strictObject(jobResultFields)
		.superRefine(exactlyOneOf(Object.keys(jobResultFields)))
		.meta({
			description:
				'What the job produced; exactly one member, named after the job type, is set',
		})
);

export type JobResult = z.output<typeof jobResultSchema>;
