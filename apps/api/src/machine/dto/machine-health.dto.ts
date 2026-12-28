/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { MACHINE_OFFER_LIMITS } from '@snapflow/schemas/machine/constants/machine-host-settings.constants';
import * as z from 'zod';
import { MINIMUM_POSITIVE_INTEGER } from '../../common/constants/integer.constants';
import { int32 } from '../../common/dto/fields/number.field';
import { sha256Hex } from '../../usage/schemas/machine-usage-envelope.schema';
import {
	MACHINE_READINESS_REASON_MAX_LENGTH,
	MACHINE_SERVICE_HEALTH_MAX_ITEMS,
	MACHINE_SSH_HOST_PUBLIC_KEY_MAX_LENGTH,
} from '../constants/machine.constants';
import {
	MACHINE_APP_VERSION_EXAMPLE,
	MACHINE_DESCRIPTIONS,
	MACHINE_EXAMPLES,
} from '../constants/machine-fields.constants';
import { REPORTED_GPU_CARD_LIMITS } from '../constants/machine-gpu.constants';
import { MACHINE_REGISTRATION_APP_VERSION_MAX_LENGTH } from '../constants/machine-registration.constants';
import { machineReadinessStateSchema } from '../enums/machine-readiness-state.enum';
import { MEBIBYTES_PER_GIBIBYTE } from '../utils/machine-memory.util';
import {
	hostPresentSchema,
	reportedGpuCardSchema,
} from './machine-gpu-card.dto';
import { machineRuntimeCapabilitiesSchema } from './machine-runtime-capabilities.dto';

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

const MAXIMUM_USAGE_PERCENTAGE = 100;
const usagePercentage = z.number().min(0).max(MAXIMUM_USAGE_PERCENTAGE);
const cpuCores = z
	.number()
	.nonnegative()
	.max(MACHINE_OFFER_LIMITS.MAXIMUM_VCPUS);
const diskGiB = z
	.number()
	.nonnegative()
	.max(MACHINE_OFFER_LIMITS.MAXIMUM_DISK_GIB);
const memoryMiB = int32
	.nonnegative()
	.max(MACHINE_OFFER_LIMITS.MAXIMUM_MEMORY_GIB * MEBIBYTES_PER_GIBIBYTE);
const counter = int32.nonnegative();
const positiveCounter = int32.min(MINIMUM_POSITIVE_INTEGER);
const serviceHealthText = z.string().max(MACHINE_READINESS_REASON_MAX_LENGTH);

const machineHealthMetricsSchema = contract(
	'MachineHealthMetrics',
	z.strictObject({
		currentCpuUsagePercentage: usagePercentage.meta({
			description: 'Current CPU usage percentage',
			example: 45.5,
		}),
		currentMemoryUsagePercentage: usagePercentage.meta({
			description: 'Current memory usage percentage',
			example: 60.2,
		}),
		currentDiskUsagePercentage: usagePercentage.meta({
			description: 'Current disk usage percentage',
			example: 35.8,
		}),
		currentAllocatedCpu: cpuCores.meta({
			description: 'Currently allocated CPU cores',
			example: 8,
		}),
		currentAllocatedMemoryMiB: memoryMiB.meta({
			description: MACHINE_DESCRIPTIONS.allocatedMemoryMiB,
			example: MACHINE_EXAMPLES.allocatedMemoryMiB,
		}),
		currentAllocatedDiskGiB: diskGiB.meta({
			description: 'Currently allocated disk in GiB',
			example: 100,
		}),
		currentSupportCpu: cpuCores.meta({
			description:
				'CPU cores the machine holds outside sandboxes, such as for image builders',
			example: 2,
		}),
		currentSupportMemoryMiB: memoryMiB.meta({
			description:
				'Memory in MiB the machine holds outside sandboxes, such as for image builders',
			example: 4352,
		}),
		currentSupportDiskGiB: diskGiB.meta({
			description:
				'Disk in GiB the machine holds outside sandboxes: image builders and their build disks, and image caches',
			example: 40,
		}),
		currentSnapshotCount: counter.meta({
			description: 'Number of snapshots currently stored',
			example: 5,
		}),
		currentStartedWorkloads: counter.meta({
			description: 'Number of started workloads',
			example: 10,
		}),
		cpu: cpuCores.meta({
			description: 'Total CPU cores on the machine',
			example: MACHINE_EXAMPLES.cpu,
		}),
		allocatableMemoryMiB: memoryMiB.meta({
			description: MACHINE_DESCRIPTIONS.allocatableMemoryMiB,
			example: MACHINE_EXAMPLES.allocatableMemoryMiB,
		}),
		vmMemoryOverheadMiB: memoryMiB.meta({
			description: MACHINE_DESCRIPTIONS.vmMemoryOverheadMiB,
			example: MACHINE_EXAMPLES.vmMemoryOverheadMiB,
		}),
		vcpuGranularity: positiveCounter.meta({
			description: MACHINE_DESCRIPTIONS.vcpuGranularity,
			example: MACHINE_EXAMPLES.vcpuGranularity,
		}),
		sharesCoresAcrossTeams: z.boolean().meta({
			description: MACHINE_DESCRIPTIONS.sharesCoresAcrossTeams,
		}),
		diskGiB: diskGiB.meta({
			description:
				'Disk capacity in GiB the machine offers and admits workloads against',
			example: MACHINE_EXAMPLES.diskGiB,
		}),
		gpuCards: z
			.array(reportedGpuCardSchema)
			.max(REPORTED_GPU_CARD_LIMITS.COUNT)
			.meta({ description: 'Every NVIDIA GPU in the machine' }),
		hostPresent: hostPresentSchema,
	})
);

export const machineServiceHealthSchema = contract(
	'MachineServiceHealth',
	z.strictObject({
		serviceName: serviceHealthText.meta({
			description: 'Name of the service being checked',
			example: 'machine',
		}),
		healthy: z.boolean().meta({
			description: 'Whether the service is healthy',
			example: false,
		}),
		errorReason: serviceHealthText.optional().meta({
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
			.meta({ description: MACHINE_DESCRIPTIONS.runtimeCapabilities }),
		metrics: machineHealthMetricsSchema
			.optional()
			.meta({ description: 'Machine metrics' }),
		serviceHealth: z
			.array(machineServiceHealthSchema)
			.max(MACHINE_SERVICE_HEALTH_MAX_ITEMS)
			.optional()
			.meta({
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
		appVersion: z
			.string()
			.max(MACHINE_REGISTRATION_APP_VERSION_MAX_LENGTH)
			.meta({
				description: 'Snapflow version',
				example: MACHINE_APP_VERSION_EXAMPLE,
			}),
	})
);

export type MachineHealthcheckDto = z.output<typeof machineHealthcheckSchema>;
