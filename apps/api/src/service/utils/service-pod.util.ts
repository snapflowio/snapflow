/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { parseCommandWords } from '@snapflow/schemas/common/utils/command-words.util';
import { ServiceMountType } from '@snapflow/schemas/service/enums/service-mount-type.enum';
import type {
	ContainerMount,
	ContainerRestartPolicy,
	WorkloadContainer,
} from '../../machine/dto/contract/workload-pod.dto';
import { ContainerMountKind } from '../../workload/enums/container-mount-kind.enum';
import { ContainerRestartPolicyKind } from '../../workload/enums/container-restart-policy-kind.enum';
import { ContainerSeccompProfile } from '../../workload/enums/container-seccomp-profile.enum';
import type { WorkloadPodSource } from '../../workload/utils/runtime/workload-runtime-spec.util';
import type { Service } from '../entities/service.entity';
import type { OpenedServiceMount } from '../types/service-mount.types';
import type { ServiceRuntime } from '../types/service-runtime.types';
import { containerHealth } from './readiness/container-health.util';

export const ENVIRONMENT_NETWORK_DOMAIN = 'internal';

const LAUNCH_SHELL = ['sh', '-c'] as const;
const LAUNCH_NAME = 'launch';
const RUN_PROGRAM = 'exec "$@"';

const DEFAULT_CONTAINER_RESTART_POLICY: ContainerRestartPolicy = {
	kind: ContainerRestartPolicyKind.ALWAYS,
};

function restartPolicy(service: Service): ContainerRestartPolicy {
	return service.restartPolicy ?? DEFAULT_CONTAINER_RESTART_POLICY;
}

function containerMount(mount: OpenedServiceMount): ContainerMount {
	if (mount.type === ServiceMountType.VOLUME) {
		return {
			kind: ContainerMountKind.DATA_VOLUME,
			source: mount.volumeName ?? undefined,
			target: mount.mountPath,
		};
	}
	return {
		kind: ContainerMountKind.FILE,
		target: mount.mountPath,
		content: mount.content ?? '',
	};
}

function containerProgram(
	service: Service,
	{ launch, arguments: runtimeArguments = [] }: ServiceRuntime
): Pick<WorkloadContainer, 'entrypoint' | 'command'> {
	const command = service.command?.trim();
	const program = (command && parseCommandWords(command)) || undefined;
	const args = [...runtimeArguments, ...(service.args ?? [])];
	if (launch) {
		return {
			entrypoint: [
				...LAUNCH_SHELL,
				`${launch.setup}\n${RUN_PROGRAM}`,
				LAUNCH_NAME,
			],
			command: [...(program ?? launch.program), ...args],
		};
	}
	return {
		entrypoint: program,
		command: args.length > 0 ? args : undefined,
	};
}

function serviceContainer(
	service: Service,
	image: string,
	mounts: readonly OpenedServiceMount[],
	runtime: ServiceRuntime
): WorkloadContainer {
	const containerMounts = [
		...mounts.map(containerMount),
		...(runtime.mounts ?? []),
	];
	return {
		name: service.appName,
		image,
		...containerProgram(service, runtime),
		mounts: containerMounts.length > 0 ? containerMounts : undefined,
		workload: {
			restartPolicy: restartPolicy(service),
			stopGracePeriodSeconds: service.stopGracePeriodSeconds ?? undefined,
			postStart: runtime.postStart,
			...(service.healthCheck && containerHealth(service.healthCheck)),
		},
		seccomp: ContainerSeccompProfile.DEFAULT,
		shmSizeBytes: service.shmSizeBytes ?? undefined,
		ulimits: service.ulimits ?? undefined,
		init: true,
		gpu: service.gpu > 0 || undefined,
	};
}

export function servicePod(
	service: Service,
	image: string,
	mounts: readonly OpenedServiceMount[],
	runtime: ServiceRuntime
): WorkloadPodSource {
	return {
		spec: {
			containers: [serviceContainer(service, image, mounts, runtime)],
			searchDomains: [ENVIRONMENT_NETWORK_DOMAIN],
		},
		restart: {
			policy: restartPolicy(service).kind,
		},
	};
}
