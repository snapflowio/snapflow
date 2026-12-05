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
import {
	nonnegativeInteger,
	positiveInteger,
} from '../../common/dto/fields/number.field';
import { sha256Hex } from '../../usage/schemas/machine-usage-envelope.schema';
import {
	MACHINE_READINESS_REASON_MAX_LENGTH,
	MACHINE_SSH_HOST_PUBLIC_KEY_MAX_LENGTH,
} from '../constants/machine.constants';
import { machineReadinessStateSchema } from '../enums/machine-readiness-state.enum';
import { machineRuntimeCapabilitiesSchema } from './machine-runtime-capabilities.dto';

const ALLOCATED_MEMORY_MIB_DESCRIPTION =
	'Memory committed to sandboxes in MiB, each counted as its guest memory plus the VM memory overhead';
const ALLOCATABLE_MEMORY_MIB_DESCRIPTION =
	'Memory in MiB the machine admits sandboxes against: its RAM, less the host reserve, capped by the offer';
const VM_MEMORY_OVERHEAD_MIB_DESCRIPTION =
	'Memory in MiB each sandbox VM consumes beyond its guest memory';
const VCPU_GRANULARITY_DESCRIPTION =
	'vCPUs the machine admits as one unit; each sandbox takes its vCPUs rounded up to a multiple of this';
const RUNTIME_CAPABILITIES_DESCRIPTION =
	'MicroVM machine, artifact, and runtime feature capabilities';
const MACHINE_APP_VERSION_EXAMPLE = 'v0.0.0-dev';

export const MACHINE_DESCRIPTIONS = {
	allocatedMemoryMiB: ALLOCATED_MEMORY_MIB_DESCRIPTION,
	allocatableMemoryMiB: ALLOCATABLE_MEMORY_MIB_DESCRIPTION,
	vmMemoryOverheadMiB: VM_MEMORY_OVERHEAD_MIB_DESCRIPTION,
	vcpuGranularity: VCPU_GRANULARITY_DESCRIPTION,
	runtimeCapabilities: RUNTIME_CAPABILITIES_DESCRIPTION,
	appVersionExample: MACHINE_APP_VERSION_EXAMPLE,
} as const;

const machineReadinessSchema = contract(
	'MachineReadiness',
	z.strictObject({
		state: machineReadinessStateSchema,
		reason: z
			.string()
			.max(MACHINE_READINESS_REASON_MAX_LENGTH)
			.optional()
			.meta({ description: 'Bounded host-safe reason when readiness failed' }),
	})
);

const machineHealthMetricsSchema = contract(
	'MachineHealthMetrics',
	z.strictObject({
		currentCpuUsagePercentage: z
			.number()
			.meta({ description: 'Current CPU usage percentage', example: 45.5 }),
		currentMemoryUsagePercentage: z
			.number()
			.meta({ description: 'Current memory usage percentage', example: 60.2 }),
		currentDiskUsagePercentage: z
			.number()
			.meta({ description: 'Current disk usage percentage', example: 35.8 }),
		currentAllocatedCpu: z
			.number()
			.meta({ description: 'Currently allocated CPU cores', example: 8 }),
		currentAllocatedMemoryMiB: nonnegativeInteger.meta({
			description: ALLOCATED_MEMORY_MIB_DESCRIPTION,
			example: 5376,
		}),
		currentAllocatedDiskGiB: z
			.number()
			.meta({ description: 'Currently allocated disk in GiB', example: 100 }),
		currentSupportCpu: z.number().nonnegative().meta({
			description:
				'CPU cores the machine holds outside sandboxes, such as for image builders',
			example: 2,
		}),
		currentSupportMemoryMiB: nonnegativeInteger.meta({
			description:
				'Memory in MiB the machine holds outside sandboxes, such as for image builders',
			example: 4352,
		}),
		currentSupportDiskGiB: z.number().nonnegative().meta({
			description:
				'Disk in GiB the machine holds outside sandboxes: image builders and their build disks, image caches and volumes',
			example: 40,
		}),
		currentSnapshotCount: z.number().meta({
			description: 'Number of snapshots currently stored',
			example: 5,
		}),
		currentStartedSandboxes: z
			.number()
			.meta({ description: 'Number of started sandboxes', example: 10 }),
		cpu: z
			.number()
			.meta({ description: 'Total CPU cores on the machine', example: 8 }),
		allocatableMemoryMiB: nonnegativeInteger.meta({
			description: ALLOCATABLE_MEMORY_MIB_DESCRIPTION,
			example: 15360,
		}),
		vmMemoryOverheadMiB: nonnegativeInteger.meta({
			description: VM_MEMORY_OVERHEAD_MIB_DESCRIPTION,
			example: 256,
		}),
		vcpuGranularity: positiveInteger.meta({
			description: VCPU_GRANULARITY_DESCRIPTION,
			example: 2,
		}),
		diskGiB: z.number().meta({
			description:
				'Disk capacity in GiB the machine offers and admits workloads against',
			example: 100,
		}),
		passthroughGpuCount: nonnegativeInteger.meta({
			description:
				'GPUs the machine can pass through to sandboxes and admits workloads against',
			example: 1,
		}),
	})
);

export const machineServiceHealthSchema = contract(
	'MachineServiceHealth',
	z.strictObject({
		serviceName: z.string().meta({
			description: 'Name of the service being checked',
			example: 'machine',
		}),
		healthy: z.boolean().meta({
			description: 'Whether the service is healthy',
			example: false,
		}),
		errorReason: z.string().optional().meta({
			description: 'Error reason if the service is unhealthy',
			example: 'Cannot connect to the machine',
		}),
	})
);

export type MachineServiceHealthDto = z.output<
	typeof machineServiceHealthSchema
>;

export const machineHealthcheckSchema = contract(
	'MachineHealthcheck',
	z.strictObject({
		inventoryDigest: sha256Hex.optional().meta({
			description:
				'SHA-256 digest over the sorted machine hardware fingerprint components',
		}),
		readiness: machineReadinessSchema,
		runtimeCapabilities: machineRuntimeCapabilitiesSchema
			.optional()
			.meta({ description: RUNTIME_CAPABILITIES_DESCRIPTION }),
		metrics: machineHealthMetricsSchema
			.optional()
			.meta({ description: 'Machine metrics' }),
		serviceHealth: z.array(machineServiceHealthSchema).optional().meta({
			description: 'Health status of individual services on the machine',
		}),
		sshHostPublicKey: z
			.string()
			.max(MACHINE_SSH_HOST_PUBLIC_KEY_MAX_LENGTH)
			.optional()
			.meta({
				description:
					'Authorized-key representation of the SSH relay key on the machine',
			}),
		appVersion: z.string().meta({
			description: 'Snapflow version',
			example: MACHINE_APP_VERSION_EXAMPLE,
		}),
	})
);

export type MachineHealthcheckDto = z.output<typeof machineHealthcheckSchema>;
