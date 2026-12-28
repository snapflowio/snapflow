/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { displayName } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { ORGANIZATION_ARCHIVE_INTERVAL_MINUTES } from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import {
	DEFAULT_WORKLOAD_CPU,
	DEFAULT_WORKLOAD_DISK_GIB,
	DEFAULT_WORKLOAD_MEMORY_GIB,
} from '@snapflow/schemas/workload/constants/workload.constants';
import { workloadSettingsSchema } from '@snapflow/schemas/workload/schemas/workload-settings.schema';
import * as z from 'zod';
import { createBuildInfoSchema } from '../../build/dto/create-build-info.dto';
import { int32, positiveInt32 } from '../../common/dto/fields/number.field';
import { boundedRecord } from '../../common/dto/fields/record.field';
import { CpuClass, cpuClassSchema } from '../../machine/enums/cpu-class.enum';
import { secretBindingSchema } from '../../secrets/dto/secret.dto';
import { EGRESS_BANDWIDTH_BPS_EXAMPLE } from '../../workload/constants/network.constants';
import { WORKLOAD_ENV_LIMITS } from '../../workload/constants/workload.constants';
import {
	gpuTypePreferences,
	sandboxGpu,
} from '../../workload/dto/fields/resource.field';
import { placementRequestSchema } from '../../workload/dto/placement.dto';
import { workloadVolumeSchema } from '../../workload/dto/workload-volume.dto';
import {
	GuestCapability,
	guestCapabilitySchema,
} from '../../workload/enums/guest-capability.enum';
import {
	WorkloadMode,
	workloadModeSchema,
} from '../../workload/enums/workload-mode.enum';
import {
	CREATE_SANDBOX_OS_USER_DESCRIPTION,
	EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
	EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES,
	MAXIMUM_ARCHIVE_INTERVAL_MINUTES,
	SANDBOX_OS_USER_EXAMPLE,
} from '../constants/sandbox.constants';
import {
	domainAllowList,
	egressBandwidthBps,
	networkAllowList,
} from './fields/network-policy.field';
import { sandboxLabels } from './sandbox-labels.dto';

export const createSandboxSchema = contract(
	'CreateSandbox',
	z
		.strictObject({
			name: displayName.optional().meta({
				description:
					'The name of the sandbox. If not provided, the sandbox ID will be used as the name',
				example: 'MySandbox',
			}),
			environmentId: z.uuid().optional().meta({
				description:
					'Environment the sandbox belongs to. It follows the access rules of the project of the environment; left out, the sandbox belongs to the organization only',
			}),
			joinEnvironmentNetwork: z.boolean().optional().meta({
				description:
					'Join the private network of the environment. The sandbox then runs on the machine of the environment and the services there reach it by its ID',
				default: false,
			}),
			mode: workloadModeSchema.meta({ example: WorkloadMode.EPHEMERAL }),
			capabilities: z
				.array(guestCapabilitySchema)
				.optional()
				.meta({
					description:
						'Guest platform capabilities to activate. Desktop adds a graphical desktop for computer use. Docker starts a Docker Engine and mounts its socket on /var/run/docker.sock.',
					example: [GuestCapability.DESKTOP],
				}),
			snapshot: z.string().optional().meta({
				description: 'The ID or name of the snapshot used for the sandbox',
				example: 'ubuntu-4vcpu-8ram-100gb',
			}),
			user: z.string().nonempty().optional().meta({
				description: CREATE_SANDBOX_OS_USER_DESCRIPTION,
				example: SANDBOX_OS_USER_EXAMPLE,
			}),
			env: boundedRecord(
				z.string().max(WORKLOAD_ENV_LIMITS.maxValueLength),
				WORKLOAD_ENV_LIMITS
			)
				.optional()
				.meta({
					description:
						'Environment variables for the sandbox. A value may reference variables of its environment and project and managed secrets with the same placeholders as the variables of a service; they are resolved when the sandbox is created and their values are never returned',
					example: { NODE_ENV: 'production' },
				}),
			workload: workloadSettingsSchema.optional().meta({
				description:
					'How the sandbox stops, restarts, saves and checks the readiness of its workload: stop signal and grace, restart policy, lifecycle hooks and readiness probe',
			}),
			secretEnv: z.array(secretBindingSchema).optional().meta({
				description:
					'Platform-managed secret bindings exposed as environment variables to every sandbox process. Values are resolved only for transient machine delivery.',
			}),
			labels: sandboxLabels.optional().meta({
				description: 'Labels for the sandbox',
				example: { environment: 'dev', team: 'backend' },
			}),
			networkBlockAll: z.boolean().optional().meta({
				description: 'Whether to block all network access for the sandbox',
				example: false,
			}),
			networkAllowList: networkAllowList.optional(),
			domainAllowList: domainAllowList.optional(),
			egressBandwidthBps: egressBandwidthBps.optional().meta({
				description: 'Maximum sandbox egress bandwidth in bits per second',
				example: EGRESS_BANDWIDTH_BPS_EXAMPLE,
			}),
			placement: placementRequestSchema.optional().meta({
				description:
					'Where the sandbox runs: pinned to one machine, or any matching machine. Defaults to the best matching machine nearest to the caller.',
			}),
			cpu: positiveInt32.optional().meta({
				description: `CPU cores allocated to the sandbox; the snapshot's, ${DEFAULT_WORKLOAD_CPU} by default`,
				example: DEFAULT_WORKLOAD_CPU,
			}),
			cpuClass: cpuClassSchema.default(CpuClass.DEDICATED),
			gpu: sandboxGpu.optional().meta({
				description: 'GPU units allocated to the sandbox',
				example: 1,
			}),
			gpuType: gpuTypePreferences.optional().meta({
				description:
					'Preferred GPU types for the sandbox as an ordered preference list — the scheduler tries each in order and pins the sandbox to the first that has capacity.',
				example: ['rtx_4090'],
			}),
			memory: positiveInt32.optional().meta({
				description: `Memory allocated to the sandbox in GiB; the snapshot's, ${DEFAULT_WORKLOAD_MEMORY_GIB} by default`,
				example: DEFAULT_WORKLOAD_MEMORY_GIB,
			}),
			disk: positiveInt32.optional().meta({
				description: `Disk space allocated to the sandbox in GiB; the snapshot's, ${DEFAULT_WORKLOAD_DISK_GIB} by default`,
				example: DEFAULT_WORKLOAD_DISK_GIB,
			}),
			autoStopInterval: int32.optional().meta({
				description: 'Auto-stop interval in minutes (0 means disabled)',
				example: EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES,
			}),
			autoArchiveInterval: z
				.int()
				.min(ORGANIZATION_ARCHIVE_INTERVAL_MINUTES)
				.max(MAXIMUM_ARCHIVE_INTERVAL_MINUTES)
				.optional()
				.meta({
					description:
						"Minutes the sandbox stays stopped on its machine before it is archived; 0 uses the organization's archiveAfterStoppedDays",
					example: EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
				}),
			autoDeleteInterval: int32.optional().meta({
				description:
					'Auto-delete interval in minutes (negative value means disabled, 0 means delete immediately upon stopping)',
				example: EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES,
			}),
			volumes: z.array(workloadVolumeSchema).optional().meta({
				description: 'Array of volumes to attach to the sandbox',
			}),
			buildInfo: createBuildInfoSchema.optional().meta({
				description: 'Build information for the sandbox',
			}),
		})
		.superRefine(
			({ environmentId, joinEnvironmentNetwork, placement }, context) => {
				if (!joinEnvironmentNetwork) return;
				if (environmentId === undefined) {
					context.addIssue({
						code: 'custom',
						path: ['environmentId'],
						message: 'Required to join the network of an environment',
					});
				}
				if (placement !== undefined) {
					context.addIssue({
						code: 'custom',
						path: ['placement'],
						message:
							'Not accepted with joinEnvironmentNetwork, which places the sandbox on the machine of the environment',
					});
				}
			}
		)
);

export type CreateSandboxDto = z.output<typeof createSandboxSchema>;
