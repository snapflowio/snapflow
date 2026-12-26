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
import { exactlyOneOf } from '../fields/machine-contract.field';
import { benchmarkMachinePayloadSchema } from './benchmark-payload.dto';
import {
	archiveToObjectPayloadSchema,
	execFromObjectPayloadSchema,
	execToObjectPayloadSchema,
	extractFromObjectPayloadSchema,
	runCommandPayloadSchema,
} from './command-job-payload.dto';
import { restartContainerPayloadSchema } from './container-job-payload.dto';
import { buildImagePayloadSchema } from './image-build.dto';
import { machineQualificationRequestSchema } from './machine-qualification.dto';
import { prepareComposePayloadSchema } from './prepare-compose.dto';
import {
	inspectSnapshotPayloadSchema,
	publishSnapshotPayloadSchema,
	snapshotWorkloadPayloadSchema,
} from './snapshot-job-payload.dto';
import {
	backupDetachedVolumePayloadSchema,
	backupVolumesPayloadSchema,
	createWorkloadBackupPayloadSchema,
	resizeVolumePayloadSchema,
	restoreVolumePayloadSchema,
} from './volume-job-payload.dto';

const jobPayloadFields = {
	createWorkloadBackup: createWorkloadBackupPayloadSchema.optional(),
	backupVolumes: backupVolumesPayloadSchema.optional(),
	backupDetachedVolume: backupDetachedVolumePayloadSchema.optional(),
	buildImage: buildImagePayloadSchema.optional(),
	prepareCompose: prepareComposePayloadSchema.optional(),
	publishSnapshot: publishSnapshotPayloadSchema.optional(),
	inspectSnapshot: inspectSnapshotPayloadSchema.optional(),
	snapshotWorkload: snapshotWorkloadPayloadSchema.optional(),
	resizeVolume: resizeVolumePayloadSchema.optional(),
	restoreVolume: restoreVolumePayloadSchema.optional(),
	qualifyMachine: machineQualificationRequestSchema.optional(),
	benchmarkMachine: benchmarkMachinePayloadSchema.optional(),
	restartContainer: restartContainerPayloadSchema.optional(),
	runCommand: runCommandPayloadSchema.optional(),
	execToObject: execToObjectPayloadSchema.optional(),
	execFromObject: execFromObjectPayloadSchema.optional(),
	archiveToObject: archiveToObjectPayloadSchema.optional(),
	extractFromObject: extractFromObjectPayloadSchema.optional(),
};

export const jobPayloadSchema = contract(
	'JobPayload',
	z
		.object(jobPayloadFields)
		.superRefine(exactlyOneOf(Object.keys(jobPayloadFields)))
		.meta({
			description:
				'The input of the job; exactly one member, named after the job type, is set',
		})
);

export type JobPayload = z.input<typeof jobPayloadSchema>;
