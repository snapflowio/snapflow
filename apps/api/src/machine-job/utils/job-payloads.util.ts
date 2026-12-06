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
} from '../../docker-registry/utils/machine-registry.util';
import type {
	StoredJobPayload,
	VolumeBackupReference,
} from '../types/stored-job-payload.types';

interface BuildSnapshotPayloadInput {
	snapshot: string;
	dockerfile: string;
	ownerId: string;
	contextHashes: readonly string[];
	pushToInternalRegistry: boolean;
	sourceRegistries: readonly RegistryCredentials[];
	registry?: RegistryCredentials;
	cacheRegistry: RegistryCredentials;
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

export function snapshotSandboxPayload(
	reference: string,
	registry: RegistryCredentials,
	assignmentGeneration: number
): StoredJobPayload {
	return {
		snapshotSandbox: {
			reference,
			registry: machineRegistry(registry),
			assignmentGeneration,
		},
	};
}

export function createBackupPayload(
	snapshot: string,
	registry: RegistryCredentials,
	volumeBackups: VolumeBackupReference[],
	assignmentGeneration: number
): StoredJobPayload {
	return {
		createBackup: {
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
	volumeBackup: VolumeBackupReference
): StoredJobPayload {
	return { backupDetachedVolume: { volumeBackup } };
}

export function buildSnapshotPayload(
	input: BuildSnapshotPayloadInput
): StoredJobPayload {
	return {
		buildSnapshot: {
			snapshot: input.snapshot,
			dockerfile: input.dockerfile,
			ownerId: input.ownerId,
			contexts: input.contextHashes.map((hash) => ({ hash })),
			pushToInternalRegistry: input.pushToInternalRegistry,
			sourceRegistries: input.sourceRegistries.map(machineRegistry),
			registry: optionalMachineRegistry(input.registry),
			cacheRegistry: machineRegistry(input.cacheRegistry),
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
