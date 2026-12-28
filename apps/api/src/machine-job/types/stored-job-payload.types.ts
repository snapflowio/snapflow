/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BenchmarkMachinePayload } from '../../machine/dto/contract/benchmark-payload.dto';
import type {
	ArchiveToObjectPayload,
	ExecFromObjectPayload,
	ExecToObjectPayload,
	ExtractFromObjectPayload,
	JobObjectDownload,
	RunCommandPayload,
	WorkloadCommand,
} from '../../machine/dto/contract/command-job-payload.dto';
import type { RestartContainerPayload } from '../../machine/dto/contract/container-job-payload.dto';
import type {
	BuildContext,
	BuildGitSource,
	BuildImagePayload,
	ImageBuildDefinition,
} from '../../machine/dto/contract/image-build.dto';
import type { JobResult } from '../../machine/dto/contract/job-result.dto';
import type { MachineQualificationRequest } from '../../machine/dto/contract/machine-qualification.dto';
import type { PrepareComposePayload } from '../../machine/dto/contract/prepare-compose.dto';
import type {
	InspectSnapshotPayload,
	PublishSnapshotPayload,
	SnapshotWorkloadPayload,
} from '../../machine/dto/contract/snapshot-job-payload.dto';
import type {
	RestoreVolumeBackup,
	VolumeBackupObject,
} from '../../machine/dto/contract/volume-attachment.dto';
import type {
	BackupVolumesPayload,
	CreateWorkloadBackupPayload,
	ResizeVolumePayload,
	RestoreVolumePayload,
	VolumeBackupRequest,
} from '../../machine/dto/contract/volume-job-payload.dto';
import type { MultipartUpload } from '../../object-storage/types/object-multipart.types';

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

export type StoredWorkloadCommand = Omit<WorkloadCommand, 'env'> & {
	organizationId: string;
	sealedEnv: string | null;
};

type WithStoredCommand<Payload> = Omit<Payload, 'command'> & {
	command: StoredWorkloadCommand;
};

export interface StoredJobUpload extends MultipartUpload {
	destinationId: string | null;
	recipient?: string;
}

export type StoredJobObject = Omit<JobObjectDownload, 'url' | 'fileKey'> & {
	objectKey: string;
	destinationId: string | null;
	sealedFileKey?: string;
};

export interface StoredGitSource {
	source: Omit<BuildGitSource, 'http'>;
	sealedAuthentication: string;
}

export interface StoredBuildInputs {
	definition: Omit<
		ImageBuildDefinition,
		'arguments' | 'secrets' | 'environmentFile'
	>;
	git?: StoredGitSource;
	sealedInputs: string;
}

export type StoredBuildImagePayload = Omit<
	BuildImagePayload,
	'contexts' | 'definition' | 'git' | 'patches'
> &
	StoredBuildInputs & { contexts: Pick<BuildContext, 'hash'>[] };

export type StoredPrepareComposePayload = Omit<
	PrepareComposePayload,
	| 'contexts'
	| 'git'
	| 'composeFile'
	| 'patches'
	| 'variables'
	| 'environmentFile'
	| 'mountedFiles'
> & {
	contexts: Pick<BuildContext, 'hash'>[];
	git?: StoredGitSource;
	sealedInputs: string;
};

export type StoredJobResult = Omit<JobResult, 'prepareCompose'> & {
	sealedPrepareCompose?: string;
};

export interface StoredJobPayload {
	createWorkloadBackup?: WithVolumeBackupReferences<CreateWorkloadBackupPayload>;
	backupVolumes?: WithVolumeBackupReferences<BackupVolumesPayload>;
	backupDetachedVolume?: {
		volumeBackup: VolumeBackupReference;
		yieldsToAttachment: boolean;
	};
	buildImage?: StoredBuildImagePayload;
	prepareCompose?: StoredPrepareComposePayload;
	publishSnapshot?: PublishSnapshotPayload;
	inspectSnapshot?: InspectSnapshotPayload;
	snapshotWorkload?: SnapshotWorkloadPayload;
	resizeVolume?: ResizeVolumePayload;
	restoreVolume?: Omit<RestoreVolumePayload, 'backup'> & {
		backup: RestoreVolumeBackupReference;
	};
	qualifyMachine?: MachineQualificationRequest;
	benchmarkMachine?: BenchmarkMachinePayload;
	restartContainer?: RestartContainerPayload;
	runCommand?: WithStoredCommand<RunCommandPayload>;
	execToObject?: WithStoredCommand<Omit<ExecToObjectPayload, 'upload'>> & {
		upload: StoredJobUpload;
	};
	execFromObject?: WithStoredCommand<
		Omit<ExecFromObjectPayload, 'download'>
	> & { object: StoredJobObject };
	archiveToObject?: Omit<ArchiveToObjectPayload, 'upload'> & {
		upload: StoredJobUpload;
	};
	extractFromObject?: Omit<ExtractFromObjectPayload, 'download'> & {
		object: StoredJobObject;
	};
}

export type StoredJobMember<Kind extends keyof StoredJobPayload> = NonNullable<
	StoredJobPayload[Kind]
>;
