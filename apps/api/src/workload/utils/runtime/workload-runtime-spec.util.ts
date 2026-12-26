/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { WorkloadSettings } from '@snapflow/schemas/workload/schemas/workload-settings.schema';
import {
	canonicalJsonDigest,
	jsonValue,
} from '../../../common/utils/canonical-json.util';
import type { VolumeAttachment } from '../../../machine/dto/contract/volume-attachment.dto';
import type {
	ContainerWorkload,
	WorkloadPod,
} from '../../../machine/dto/contract/workload-pod.dto';
import type {
	NetworkPolicy,
	WorkloadResources,
	WorkloadRestart,
	WorkloadSource,
	WorkloadSpec,
} from '../../../machine/dto/contract/workload-spec.dto';
import { cpuShareOf } from '../../../machine/utils/cpu-class.util';
import { VOLUME_FILESYSTEM } from '../../../volume/constants/volume.constants';
import type { Volume } from '../../../volume/entities/volume.entity';
import {
	DOCKER_SOCKET_PATH,
	SANDBOX_CONTAINER_NAME,
	SANDBOX_CONTAINER_RESTART_MAX_RETRIES,
	SANDBOX_WORKLOAD_RESTART_MAX_RETRIES,
} from '../../constants/workload-pod.constants';
import type { Workload } from '../../entities/workload.entity';
import { ContainerMountKind } from '../../enums/container-mount-kind.enum';
import { ContainerRestartPolicyKind } from '../../enums/container-restart-policy-kind.enum';
import { GuestCapability } from '../../enums/guest-capability.enum';
import { WorkloadState } from '../../enums/workload-state.enum';

export type WorkloadNetworkFields = Pick<
	Workload,
	| 'networkBlockAll'
	| 'networkAllowList'
	| 'domainAllowList'
	| 'egressBandwidthBps'
	| 'networkThrottleBandwidthBps'
	| 'networkThrottleConnectionsPerSecond'
	| 'egressTierBandwidthBps'
	| 'abuseEgressBlock'
>;

type WorkloadResourceFields = Pick<
	Workload,
	| 'organizationId'
	| 'cpu'
	| 'cpuClass'
	| 'gpu'
	| 'mem'
	| 'disk'
	| 'placementInterruptible'
>;

type WorkloadSpecFields = Pick<
	Workload,
	| 'mode'
	| 'capabilities'
	| 'gpu'
	| 'name'
	| 'organizationId'
	| 'osUser'
	| 'env'
	| 'volumes'
	| 'processSettings'
>;

export type WorkloadSpecRow = WorkloadNetworkFields &
	WorkloadResourceFields &
	Pick<Workload, 'state' | 'requestedResources'>;

export type WorkloadSpecTemplate = Omit<WorkloadSpec, 'resources' | 'network'>;

export type FencedVolume = Pick<
	Volume,
	'sizeGiB' | 'attachmentGeneration' | 'fencingToken'
>;

export interface WorkloadPodSource {
	spec: WorkloadPod;
	restart: WorkloadRestart;
}

export type WorkloadSpecSource =
	| { image: { ref: string; entrypoint: string[] } }
	| { pod: WorkloadPodSource }
	| { backup: { ref: string } }
	| { fork: { sourceWorkloadId: string; snapshotDiskGib: number } };

interface WorkloadSpecInput {
	workload: WorkloadSpecFields;
	source: WorkloadSpecSource;
	fencedVolumes: ReadonlyMap<string, FencedVolume>;
	labels: Record<string, string>;
}

interface EncodedWorkloadSpec {
	runtimeSpec: WorkloadSpec;
	runtimeSpecDigest: string;
}

function tightestLimit(
	...limits: readonly (number | null | undefined)[]
): number | null {
	const defined = limits.filter(
		(limit): limit is number => typeof limit === 'number'
	);
	return defined.length > 0 ? Math.min(...defined) : null;
}

export function workloadNetworkPolicy(
	workload: WorkloadNetworkFields
): NetworkPolicy {
	const blocked = workload.abuseEgressBlock;
	const throttleBandwidthBps = workload.networkThrottleBandwidthBps;
	return {
		blockAll: blocked || workload.networkBlockAll,
		allowList: blocked ? undefined : (workload.networkAllowList ?? undefined),
		domainAllowList: blocked
			? undefined
			: (workload.domainAllowList ?? undefined),
		egressBandwidthBps:
			tightestLimit(
				workload.egressBandwidthBps,
				throttleBandwidthBps,
				workload.egressTierBandwidthBps
			) ?? undefined,
		ingressBandwidthBps: throttleBandwidthBps ?? undefined,
		newConnectionsPerSecond:
			workload.networkThrottleConnectionsPerSecond ?? undefined,
	};
}

function workloadResources(
	workload: WorkloadResourceFields
): WorkloadResources {
	return {
		cpuQuota: workload.cpu,
		cpuShare: cpuShareOf(workload),
		gpuQuota: workload.gpu,
		screenGpu:
			(workload.gpu > 0 && workload.placementInterruptible) || undefined,
		memoryQuota: workload.mem,
		storageQuota: workload.disk,
	};
}

function volumeAttachments(
	workload: Pick<Workload, 'volumes'>,
	fencedVolumes: ReadonlyMap<string, FencedVolume>
): VolumeAttachment[] {
	return workload.volumes.map((mount) => {
		const fenced = fencedVolumes.get(mount.volumeId);
		if (!fenced?.fencingToken) {
			throw new Error(`Volume ${mount.volumeId} was not fenced for attachment`);
		}
		return {
			volumeId: mount.volumeId,
			sizeGiB: fenced.sizeGiB,
			filesystem: VOLUME_FILESYSTEM,
			generation: fenced.attachmentGeneration,
			fencingToken: fenced.fencingToken,
			mountPath: mount.mountPath,
			subpath: mount.subpath,
		};
	});
}

const SINGLE_CONTAINER_RESTART: WorkloadRestart = {
	policy: ContainerRestartPolicyKind.ON_FAILURE,
	maxRetries: SANDBOX_WORKLOAD_RESTART_MAX_RETRIES,
};

function mainContainerWorkload(
	settings: WorkloadSettings | null
): ContainerWorkload {
	const restartPolicy = settings?.restartPolicy ?? {
		kind: ContainerRestartPolicyKind.ON_FAILURE,
	};
	return {
		...settings,
		restartPolicy:
			restartPolicy.kind === ContainerRestartPolicyKind.NEVER
				? restartPolicy
				: {
						...restartPolicy,
						maxRetries: SANDBOX_CONTAINER_RESTART_MAX_RETRIES,
					},
	};
}

function singleContainerPod(
	workload: WorkloadSpecFields,
	image: string,
	entrypoint: string[] | undefined
): WorkloadPod {
	return {
		containers: [
			{
				name: SANDBOX_CONTAINER_NAME,
				image,
				entrypoint,
				user: workload.osUser ?? undefined,
				env: workload.env,
				mounts: workload.capabilities.includes(GuestCapability.DOCKER)
					? [
							{
								kind: ContainerMountKind.DOCKER_SOCKET,
								target: DOCKER_SOCKET_PATH,
							},
						]
					: undefined,
				workload: mainContainerWorkload(workload.processSettings),
				privileged: workload.gpu === 0 || undefined,
				gpu: workload.gpu > 0 || undefined,
				init: true,
				stdinOpen: true,
			},
		],
	};
}

function sourceSpec(
	workload: WorkloadSpecFields,
	source: WorkloadSpecSource
): { source: WorkloadSource; pod?: WorkloadPod } {
	if ('image' in source) {
		return {
			source: { pod: {} },
			pod: singleContainerPod(
				workload,
				source.image.ref,
				source.image.entrypoint
			),
		};
	}
	if ('pod' in source) {
		return { source: { pod: {} }, pod: source.pod.spec };
	}
	if ('backup' in source) {
		return {
			source: { backup: source.backup },
			pod: singleContainerPod(workload, source.backup.ref, undefined),
		};
	}
	return { source: { fork: source.fork } };
}

export function buildWorkloadSpec(
	input: WorkloadSpecInput
): WorkloadSpecTemplate {
	const { workload } = input;
	return {
		...sourceSpec(workload, input.source),
		mode: workload.mode,
		capabilities: workload.capabilities,
		name: workload.name,
		volumes: volumeAttachments(workload, input.fencedVolumes),
		labels: input.labels,
		restart:
			'pod' in input.source
				? input.source.pod.restart
				: SINGLE_CONTAINER_RESTART,
	};
}

function deliveredResources(row: WorkloadSpecRow): WorkloadResources {
	return workloadResources(
		row.state === WorkloadState.RESIZING
			? { ...row, ...row.requestedResources }
			: row
	);
}

export function encodeWorkloadSpec(
	template: WorkloadSpecTemplate,
	row: WorkloadSpecRow
): EncodedWorkloadSpec {
	const runtimeSpec = jsonValue<WorkloadSpec>({
		...template,
		resources: deliveredResources(row),
		network: workloadNetworkPolicy(row),
	});
	return { runtimeSpec, runtimeSpecDigest: canonicalJsonDigest(runtimeSpec) };
}
