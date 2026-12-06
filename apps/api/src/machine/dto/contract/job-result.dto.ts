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
import { positiveInteger } from '../../../common/dto/fields/number.field';
import { sha256Hex } from '../../../usage/schemas/machine-usage-envelope.schema';
import { exactlyOneOf, uint64 } from '../fields/machine-contract.field';
import { benchmarkMachineResultSchema } from './benchmark-result.dto';
import { machineQualificationEvidenceEnvelopeSchema } from './machine-qualification.dto';

const sizeGB = z.number().nonnegative();

export const snapshotInfoResultSchema = contract(
	'SnapshotInfoResult',
	z.strictObject({
		name: z.string(),
		sizeGB,
		entrypoint: z.array(z.string()),
		cmd: z.array(z.string()),
		hash: sha256Hex,
	})
);

export type SnapshotInfoResult = z.output<typeof snapshotInfoResultSchema>;

export const snapshotDigestResultSchema = contract(
	'SnapshotDigestResult',
	z.strictObject({ hash: sha256Hex, sizeGB })
);

export const snapshotSandboxResultSchema = contract(
	'SnapshotSandboxResult',
	z.strictObject({
		ref: z.string(),
		hash: sha256Hex.optional(),
		sizeGB,
		entrypoint: z.array(z.string()),
		cmd: z.array(z.string()),
	})
);

export type SnapshotSandboxResult = z.output<
	typeof snapshotSandboxResultSchema
>;

export const volumeBackupResultSchema = contract(
	'VolumeBackupResult',
	z.strictObject({
		volumeId: z.uuid(),
		artifactId: z.uuid(),
		backupGeneration: positiveInteger,
		packSizeBytes: uint64,
		manifestSizeBytes: uint64.positive(),
		changedBytes: uint64,
		referencedArtifactIds: z.array(z.uuid()),
	})
);

export type VolumeBackupResult = z.output<typeof volumeBackupResultSchema>;

export const createBackupResultSchema = contract(
	'CreateBackupResult',
	z.strictObject({
		volumeBackups: z.array(volumeBackupResultSchema),
		backupSizeBytes: uint64,
	})
);

export const backupVolumesResultSchema = contract(
	'BackupVolumesResult',
	z.strictObject({ volumeBackups: z.array(volumeBackupResultSchema) })
);

const jobResultFields = {
	createBackup: createBackupResultSchema.optional(),
	backupVolumes: backupVolumesResultSchema.optional(),
	backupDetachedVolume: backupVolumesResultSchema.optional(),
	buildSnapshot: snapshotInfoResultSchema.optional(),
	publishSnapshot: snapshotInfoResultSchema.optional(),
	inspectSnapshot: snapshotDigestResultSchema.optional(),
	snapshotSandbox: snapshotSandboxResultSchema.optional(),
	qualifyMachine: machineQualificationEvidenceEnvelopeSchema.optional(),
	benchmarkMachine: benchmarkMachineResultSchema.optional(),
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
