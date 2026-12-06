/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BenchmarkMachinePayload } from '../../machine/dto/contract/benchmark-payload.dto';
import type { MachineQualificationRequest } from '../../machine/dto/contract/machine-qualification.dto';
import type {
	BuildContext,
	BuildSnapshotPayload,
	InspectSnapshotPayload,
	PublishSnapshotPayload,
	SnapshotSandboxPayload,
} from '../../machine/dto/contract/snapshot-job-payload.dto';
import type {
	RestoreVolumeBackup,
	VolumeBackupObject,
} from '../../machine/dto/contract/volume-attachment.dto';
import type {
	BackupVolumesPayload,
	CreateBackupPayload,
	ResizeVolumePayload,
	RestoreVolumePayload,
	VolumeBackupRequest,
} from '../../machine/dto/contract/volume-job-payload.dto';

type ArtifactReference = Pick<VolumeBackupObject, 'artifactId'>;

export type VolumeBackupReference = Pick<
	VolumeBackupRequest,
	| 'volumeId'
	| 'artifactId'
	| 'attachmentGeneration'
	| 'fencingToken'
	| 'backupGeneration'
> & { base?: ArtifactReference };

export type RestoreVolumeBackupReference = Pick<
	RestoreVolumeBackup,
	'expectedVolumeSizeBytes'
> & { manifest: ArtifactReference; packs: ArtifactReference[] };

type WithVolumeBackupReferences<Payload> = Omit<Payload, 'volumeBackups'> & {
	volumeBackups: VolumeBackupReference[];
};

export interface StoredJobPayload {
	createBackup?: WithVolumeBackupReferences<CreateBackupPayload>;
	backupVolumes?: WithVolumeBackupReferences<BackupVolumesPayload>;
	backupDetachedVolume?: { volumeBackup: VolumeBackupReference };
	buildSnapshot?: Omit<
		BuildSnapshotPayload,
		'contexts' | 'buildLogUploadUrl'
	> & {
		contexts: Pick<BuildContext, 'hash'>[];
	};
	publishSnapshot?: PublishSnapshotPayload;
	inspectSnapshot?: InspectSnapshotPayload;
	snapshotSandbox?: SnapshotSandboxPayload;
	resizeVolume?: ResizeVolumePayload;
	restoreVolume?: Omit<RestoreVolumePayload, 'backup'> & {
		backup: RestoreVolumeBackupReference;
	};
	qualifyMachine?: MachineQualificationRequest;
	benchmarkMachine?: BenchmarkMachinePayload;
}
