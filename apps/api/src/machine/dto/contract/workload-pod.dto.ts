/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { NETWORKING_INPUT_LIMITS } from '@snapflow/schemas/networking/constants/networking.constants';
import {
	MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS,
	WORKLOAD_LIMITS,
} from '@snapflow/schemas/workload/constants/workload.constants';
import {
	workloadExecActionSchema,
	workloadHookSchema,
	workloadHttpActionSchema,
	workloadReadinessSchema,
	workloadSaveSchema,
	workloadStopSignalSchema,
	workloadTcpProbeSchema,
} from '@snapflow/schemas/workload/schemas/workload-settings.schema';
import * as z from 'zod';
import {
	int64,
	nonnegativeInteger,
} from '../../../common/dto/fields/number.field';
import { sha256Hex } from '../../../usage/schemas/machine-usage-envelope.schema';
import {
	CONTAINER_ULIMIT_NAMES,
	UNLIMITED_ULIMIT,
	WORKLOAD_POD_LIMITS,
} from '../../../workload/constants/workload-pod.constants';
import { containerDependencyConditionSchema } from '../../../workload/enums/container-dependency-condition.enum';
import { containerMountKindSchema } from '../../../workload/enums/container-mount-kind.enum';
import { containerRestartPolicyKindSchema } from '../../../workload/enums/container-restart-policy-kind.enum';
import { containerSeccompProfileSchema } from '../../../workload/enums/container-seccomp-profile.enum';
import { podPortProtocolSchema } from '../../../workload/enums/pod-port-protocol.enum';
import { hasStartOrder } from '../../utils/desired-state/container-start-order.util';
import {
	nonBlankString,
	requireUnique,
	uint64,
} from '../fields/machine-contract.field';

const MINIMUM_POSITIVE_SECONDS = 1;

const positiveSeconds = (maximum: number) =>
	z.int().min(MINIMUM_POSITIVE_SECONDS).max(maximum);

const probeFailures = z.int().min(1).max(WORKLOAD_LIMITS.probeFailures);

const port = z
	.int()
	.min(NETWORKING_INPUT_LIMITS.minimumPort)
	.max(NETWORKING_INPUT_LIMITS.maximumPort);

const containerName = z
	.string()
	.max(WORKLOAD_POD_LIMITS.maximumContainerNameLength)
	.regex(WORKLOAD_POD_LIMITS.containerNamePattern);

const absolutePath = z.string().startsWith('/');

const probeAction = z.discriminatedUnion('kind', [
	workloadExecActionSchema,
	workloadHttpActionSchema,
	workloadTcpProbeSchema,
]);

export const containerRestartPolicySchema = contract(
	'ContainerRestartPolicy',
	z.strictObject({
		kind: containerRestartPolicyKindSchema,
		exitCodes: z
			.array(z.int().min(1).max(WORKLOAD_LIMITS.maximumExitCode))
			.min(1)
			.max(WORKLOAD_LIMITS.restartExitCodes)
			.optional(),
		maxRetries: nonnegativeInteger.optional(),
	})
);

export type ContainerRestartPolicy = z.input<
	typeof containerRestartPolicySchema
>;

export const containerHealthCheckSchema = contract(
	'ContainerHealthCheck',
	z.strictObject({
		probe: probeAction,
		intervalSeconds: positiveSeconds(WORKLOAD_LIMITS.probeIntervalSeconds),
		timeoutSeconds: positiveSeconds(WORKLOAD_LIMITS.probeIntervalSeconds),
		retries: probeFailures,
		startPeriodSeconds: positiveSeconds(
			WORKLOAD_LIMITS.startGraceSeconds
		).optional(),
		startIntervalSeconds: positiveSeconds(
			WORKLOAD_LIMITS.probeIntervalSeconds
		).optional(),
	})
);

export type ContainerHealthCheck = z.input<typeof containerHealthCheckSchema>;

export const containerLivenessSchema = contract(
	'ContainerLiveness',
	z.strictObject({
		probe: probeAction,
		periodSeconds: positiveSeconds(WORKLOAD_LIMITS.probeIntervalSeconds),
		failureThreshold: probeFailures,
		initialDelaySeconds: positiveSeconds(
			WORKLOAD_LIMITS.startGraceSeconds
		).optional(),
	})
);

export const containerWorkloadSchema = contract(
	'ContainerWorkload',
	z.strictObject({
		stopSignal: workloadStopSignalSchema.optional(),
		stopGracePeriodSeconds: nonnegativeInteger
			.max(MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS)
			.optional(),
		restartPolicy: containerRestartPolicySchema.optional(),
		postStart: workloadHookSchema.optional(),
		preStop: workloadHookSchema.optional(),
		save: workloadSaveSchema.optional(),
		readiness: workloadReadinessSchema.optional(),
		minimumReadySeconds: positiveSeconds(WORKLOAD_LIMITS.startGraceSeconds)
			.optional()
			.meta({
				description:
					'Seconds a container without a readiness probe must run before the machine reports it ready; a run that ends earlier is never ready',
			}),
		health: containerHealthCheckSchema.optional(),
		liveness: containerLivenessSchema.optional(),
	})
);

export type ContainerWorkload = z.input<typeof containerWorkloadSchema>;

const executable = z.boolean().optional().meta({
	description: 'Whether the container may run the file',
});

export const mountFileSchema = contract(
	'MountFile',
	z.strictObject({
		path: nonBlankString.meta({
			description: 'Path of the file, relative to the mount',
		}),
		content: z.string(),
		executable,
	})
);

export type MountFile = z.input<typeof mountFileSchema>;

export const mountImageFilesSchema = contract(
	'MountImageFiles',
	z.strictObject({
		path: nonBlankString.meta({
			description:
				'Path of the file or directory in the files image; the root itself is .',
		}),
		digest: sha256Hex.meta({
			description: 'Changes when the files below the path change',
		}),
	})
);

export type MountImageFiles = z.input<typeof mountImageFilesSchema>;

export const containerMountSchema = contract(
	'ContainerMount',
	z.strictObject({
		kind: containerMountKindSchema,
		source: z.string().optional(),
		target: absolutePath,
		readOnly: z.boolean().optional(),
		content: z.string().optional().meta({
			description:
				'Content of a file mount, written before the container starts',
		}),
		executable,
		files: z.array(mountFileSchema).optional().meta({
			description:
				'Files written into a data volume or directory mount before the container starts; other files of a data volume are kept',
		}),
		imageFiles: mountImageFilesSchema.optional().meta({
			description:
				'Content of a file, directory or data volume mount taken from the files image of the workload; other files of a data volume are kept',
		}),
	})
);

export type ContainerMount = z.input<typeof containerMountSchema>;

export const containerDependencySchema = contract(
	'ContainerDependency',
	z.strictObject({
		container: containerName,
		condition: containerDependencyConditionSchema,
	})
);

const ulimitValue = int64.min(UNLIMITED_ULIMIT).meta({
	description: `Limit of the resource; ${UNLIMITED_ULIMIT} means unlimited`,
});

function ulimitRank(value: number): number {
	return value === UNLIMITED_ULIMIT ? Number.POSITIVE_INFINITY : value;
}

export const containerUlimitSchema = contract(
	'ContainerUlimit',
	z
		.strictObject({
			name: nonBlankString.refine(
				(name) => CONTAINER_ULIMIT_NAMES.has(name.toLowerCase()),
				`Unknown limit. Use one of ${[...CONTAINER_ULIMIT_NAMES].join(', ')}`
			),
			soft: ulimitValue,
			hard: ulimitValue,
		})
		.refine(({ soft, hard }) => ulimitRank(soft) <= ulimitRank(hard), {
			message: 'The soft limit must not be above the hard limit',
			path: ['soft'],
		})
);

const secretReferences = z.record(nonBlankString, nonBlankString).optional();

export const workloadContainerSchema = contract(
	'WorkloadContainer',
	z.strictObject({
		name: containerName,
		image: nonBlankString,
		entrypoint: z.array(z.string()).optional(),
		command: z.array(z.string()).optional(),
		workdir: absolutePath.optional(),
		user: z.string().optional(),
		hostname: z.string().optional(),
		env: z.record(z.string(), z.string()).optional(),
		secretEnv: secretReferences.meta({
			description:
				'Variables of the container that hold a workload secret, by variable name; a container without it gets every workload secret under its own name',
		}),
		secretArguments: secretReferences.meta({
			description:
				'Placeholders in the entrypoint and command that the machine replaces with a workload secret',
		}),
		mounts: z.array(containerMountSchema).optional(),
		workload: containerWorkloadSchema.optional(),
		dependsOn: z.array(containerDependencySchema).optional(),
		capAdd: z.array(nonBlankString).optional(),
		capDrop: z.array(nonBlankString).optional(),
		privileged: z.boolean().optional(),
		gpu: z.boolean().optional().meta({
			description: 'Gives the container the GPUs of the workload',
		}),
		seccomp: containerSeccompProfileSchema.optional(),
		shmSizeBytes: uint64.optional(),
		ulimits: z.array(containerUlimitSchema).optional(),
		sysctls: z.record(z.string(), z.string()).optional(),
		init: z.boolean().optional(),
		tty: z.boolean().optional(),
		stdinOpen: z.boolean().optional().meta({
			description: 'Keeps the standard input of the container open',
		}),
		networkMode: z.string().optional(),
		networkAliases: z.array(nonBlankString).optional(),
	})
);

export type WorkloadContainer = z.input<typeof workloadContainerSchema>;

export const podPortSchema = contract(
	'PodPort',
	z.strictObject({
		container: containerName,
		containerPort: port,
		guestPort: port,
		protocol: podPortProtocolSchema,
	})
);

export type PodPort = z.input<typeof podPortSchema>;

export const podHostAliasSchema = contract(
	'PodHostAlias',
	z.strictObject({
		address: z.union([z.ipv4(), z.ipv6()]),
		hostnames: z.array(nonBlankString).min(1),
	})
);

export const workloadPodSchema = contract(
	'WorkloadPod',
	z
		.strictObject({
			containers: z
				.array(workloadContainerSchema)
				.min(1)
				.max(WORKLOAD_POD_LIMITS.maximumContainers),
			ports: z
				.array(podPortSchema)
				.max(WORKLOAD_POD_LIMITS.maximumPorts)
				.optional(),
			filesImage: nonBlankString.optional().meta({
				description: 'Image that holds the files the containers mount from it',
			}),
			hosts: z.array(podHostAliasSchema).optional(),
			searchDomains: z
				.array(nonBlankString)
				.max(WORKLOAD_POD_LIMITS.maximumSearchDomains)
				.optional(),
		})
		.superRefine((pod, context) =>
			requireUnique(
				context,
				pod.containers,
				(container) => container.name,
				'containers'
			)
		)
		.refine(({ containers }) => hasStartOrder(containers), {
			message:
				'Containers must not depend on an unknown container or on each other in a circle',
			path: ['containers'],
		})
		.refine(
			({ containers, filesImage }) =>
				filesImage !== undefined ||
				!containers.some(({ mounts }) =>
					mounts?.some(({ imageFiles }) => imageFiles)
				),
			{
				message: 'Mounts with image files need a files image',
				path: ['filesImage'],
			}
		)
		.meta({
			description:
				'The OCI containers the workload runs; the machine converts it to its pod spec directly',
		})
);

export type WorkloadPod = z.input<typeof workloadPodSchema>;
