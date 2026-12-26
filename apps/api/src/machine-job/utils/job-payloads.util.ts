/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	machineRegistry,
	type RegistryCredentials,
} from '../../registry/utils/machine-registry.util';
import type {
	StoredBuildImagePayload,
	StoredBuildInputs,
	StoredJobPayload,
	StoredPrepareComposePayload,
	VolumeBackupReference,
} from '../types/stored-job-payload.types';

export interface BuildImagePayloadInput
	extends StoredBuildInputs,
		Pick<
			StoredBuildImagePayload,
			'image' | 'ownerId' | 'timeoutSeconds' | 'reservation'
		> {
	contextHashes: readonly string[];
	sourceRegistries: readonly RegistryCredentials[];
	registry?: RegistryCredentials;
	mirrorRegistry: RegistryCredentials;
}

interface PrepareComposePayloadInput
	extends Omit<
		StoredPrepareComposePayload,
		'contexts' | 'registry' | 'mirrorRegistry'
	> {
	contextHashes: readonly string[];
	registry: RegistryCredentials;
	mirrorRegistry: RegistryCredentials;
}

interface PublishSnapshotPayloadInput {
	sourceRef: string;
	sourceRegistry?: RegistryCredentials;
	destinationRef: string;
	destinationRegistry: RegistryCredentials;
}

function optionalMachineRegistry(credentials: RegistryCredentials | undefined) {
	return credentials ? machineRegistry(credentials) : undefined;
}

export function snapshotWorkloadPayload(
	reference: string,
	registry: RegistryCredentials,
	assignmentGeneration: number
): StoredJobPayload {
	return {
		snapshotWorkload: {
			reference,
			registry: machineRegistry(registry),
			assignmentGeneration,
		},
	};
}

export function createWorkloadBackupPayload(
	snapshot: string,
	registry: RegistryCredentials,
	volumeBackups: VolumeBackupReference[],
	assignmentGeneration: number
): StoredJobPayload {
	return {
		createWorkloadBackup: {
			snapshot,
			registry: machineRegistry(registry),
			volumeBackups,
			assignmentGeneration,
		},
	};
}

export function backupVolumesPayload(
	volumeBackups: VolumeBackupReference[],
	assignmentGeneration: number
): StoredJobPayload {
	return { backupVolumes: { volumeBackups, assignmentGeneration } };
}

export function backupDetachedVolumePayload(
	volumeBackup: VolumeBackupReference,
	yieldsToAttachment: boolean
): StoredJobPayload {
	return { backupDetachedVolume: { volumeBackup, yieldsToAttachment } };
}

export function buildImagePayload({
	contextHashes,
	sourceRegistries,
	registry,
	mirrorRegistry,
	...input
}: BuildImagePayloadInput): StoredJobPayload {
	return {
		buildImage: {
			...input,
			contexts: contextHashes.map((hash) => ({ hash })),
			pushToInternalRegistry: registry !== undefined,
			sourceRegistries: sourceRegistries.map(machineRegistry),
			registry: optionalMachineRegistry(registry),
			mirrorRegistry: machineRegistry(mirrorRegistry),
		},
	};
}

export function prepareComposePayload({
	contextHashes,
	registry,
	mirrorRegistry,
	...input
}: PrepareComposePayloadInput): StoredJobPayload {
	return {
		prepareCompose: {
			...input,
			contexts: contextHashes.map((hash) => ({ hash })),
			registry: machineRegistry(registry),
			mirrorRegistry: machineRegistry(mirrorRegistry),
		},
	};
}

export function publishSnapshotPayload(
	input: PublishSnapshotPayloadInput
): StoredJobPayload {
	return {
		publishSnapshot: {
			sourceRef: input.sourceRef,
			sourceRegistry: optionalMachineRegistry(input.sourceRegistry),
			destinationRef: input.destinationRef,
			destinationRegistry: machineRegistry(input.destinationRegistry),
		},
	};
}

export function inspectSnapshotPayload(
	snapshot: string,
	registry?: RegistryCredentials
): StoredJobPayload {
	return {
		inspectSnapshot: { snapshot, registry: optionalMachineRegistry(registry) },
	};
}
