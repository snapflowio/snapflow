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
import { machineQualificationRequestSchema } from './machine-qualification.dto';
import {
	buildSnapshotPayloadSchema,
	inspectSnapshotPayloadSchema,
	publishSnapshotPayloadSchema,
	snapshotSandboxPayloadSchema,
} from './snapshot-job-payload.dto';
import {
	backupDetachedVolumePayloadSchema,
	backupVolumesPayloadSchema,
	createBackupPayloadSchema,
	resizeVolumePayloadSchema,
	restoreVolumePayloadSchema,
} from './volume-job-payload.dto';

const jobPayloadFields = {
	createBackup: createBackupPayloadSchema.optional(),
	backupVolumes: backupVolumesPayloadSchema.optional(),
	backupDetachedVolume: backupDetachedVolumePayloadSchema.optional(),
	buildSnapshot: buildSnapshotPayloadSchema.optional(),
	publishSnapshot: publishSnapshotPayloadSchema.optional(),
	inspectSnapshot: inspectSnapshotPayloadSchema.optional(),
	snapshotSandbox: snapshotSandboxPayloadSchema.optional(),
	resizeVolume: resizeVolumePayloadSchema.optional(),
	restoreVolume: restoreVolumePayloadSchema.optional(),
	qualifyMachine: machineQualificationRequestSchema.optional(),
	benchmarkMachine: benchmarkMachinePayloadSchema.optional(),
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
