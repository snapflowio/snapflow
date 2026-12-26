/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrUndefined } from '../../common/utils/time.util';
import { locationCode } from '../../location/dto/fields/location-code.field';
import { locationSchema, toLocationDto } from '../../location/dto/location.dto';
import {
	MACHINE_APP_VERSION_EXAMPLE,
	MACHINE_DESCRIPTIONS,
	MACHINE_EXAMPLES,
} from '../constants/machine-fields.constants';
import type { Machine } from '../entities/machine.entity';
import { gpuOfferProblemSchema } from '../enums/gpu-offer-problem.enum';
import { MachineState, machineStateSchema } from '../enums/machine-state.enum';
import { machineHostSettings } from '../utils/host-settings/machine-host-settings.util';
import { gpuOfferProblem } from '../utils/machine-gpu.util';
import {
	hostPresentSchema,
	machineGpuCardSchema,
	toMachineGpuCardDtos,
} from './machine-gpu-card.dto';
import { machineServiceHealthSchema } from './machine-health.dto';
import { machineHostSettingsSchema } from './machine-host-settings.dto';
import {
	machineDiagnosticsSchema,
	machineLocalBenchmarkSchema,
	machinePaymentHoldsSchema,
} from './machine-report.dto';
import { machineRuntimeCapabilitiesSchema } from './machine-runtime-capabilities.dto';
import { machineUpdateStatusSchema } from './machine-update-status.dto';

export const machineFields = z.object({
	id: z
		.string()
		.meta({ description: 'The ID of the machine', example: 'machine123' }),
	organizationId: z
		.uuid()
		.meta({ description: 'Organization that owns this machine' }),
	identityKeyId: z
		.string()
		.optional()
		.meta({ description: 'Registered Ed25519 machine identity key ID' }),
	cpu: z.number().meta({
		description: 'The CPU capacity of the machine',
		example: MACHINE_EXAMPLES.cpu,
	}),
	allocatableMemoryMiB: z.int().meta({
		description: MACHINE_DESCRIPTIONS.allocatableMemoryMiB,
		example: MACHINE_EXAMPLES.allocatableMemoryMiB,
	}),
	vmMemoryOverheadMiB: z.int().meta({
		description: MACHINE_DESCRIPTIONS.vmMemoryOverheadMiB,
		example: MACHINE_EXAMPLES.vmMemoryOverheadMiB,
	}),
	vcpuGranularity: z.int().meta({
		description: MACHINE_DESCRIPTIONS.vcpuGranularity,
		example: MACHINE_EXAMPLES.vcpuGranularity,
	}),
	sharesCoresAcrossTeams: z.boolean().meta({
		description: MACHINE_DESCRIPTIONS.sharesCoresAcrossTeams,
	}),
	disk: z.number().meta({
		description: 'The disk capacity of the machine in GiB',
		example: MACHINE_EXAMPLES.diskGiB,
	}),
	currentCpuUsagePercentage: z.number().optional().meta({
		description: 'Current CPU usage percentage',
		example: MACHINE_EXAMPLES.cpuUsagePercentage,
	}),
	currentMemoryUsagePercentage: z.number().optional().meta({
		description: 'Current RAM usage percentage',
		example: MACHINE_EXAMPLES.memoryUsagePercentage,
	}),
	currentDiskUsagePercentage: z.number().optional().meta({
		description: 'Current disk usage percentage',
		example: MACHINE_EXAMPLES.diskUsagePercentage,
	}),
	currentAllocatedCpu: z.number().optional().meta({
		description: 'Current allocated CPU',
		example: MACHINE_EXAMPLES.allocatedCpu,
	}),
	currentAllocatedMemoryMiB: z.int().optional().meta({
		description: MACHINE_DESCRIPTIONS.allocatedMemoryMiB,
		example: MACHINE_EXAMPLES.allocatedMemoryMiB,
	}),
	currentAllocatedDiskGiB: z.number().optional().meta({
		description: 'Current allocated disk in GiB',
		example: MACHINE_EXAMPLES.allocatedDiskGiB,
	}),
	currentSnapshotCount: z.int().optional().meta({
		description: 'Current snapshot count',
		example: MACHINE_EXAMPLES.snapshotCount,
	}),
	currentStartedWorkloads: z.int().optional().meta({
		description: 'Current number of started workloads',
		example: MACHINE_EXAMPLES.startedWorkloads,
	}),
	location: locationSchema.nullable().meta({
		description:
			'Where the machine is, from IP geolocation of its connections; null until it is known',
	}),
	name: z
		.string()
		.meta({ description: 'The name of the machine', example: 'machine1' }),
	state: machineStateSchema.meta({
		description: 'The state of the machine',
		example: MachineState.INITIALIZING,
	}),
	readinessReason: z.string().optional().meta({
		description: 'Host-safe explanation for a failed readiness transition',
	}),
	lastChecked: z.iso.datetime().optional().meta({
		description: 'The last time the machine was checked',
		example: TIMESTAMP_EXAMPLE,
	}),
	unschedulable: z.boolean().meta({
		description:
			'Whether the host or Snapflow paused the machine; a paused machine takes no new sandboxes',
		example: false,
	}),
	staffPauseReason: z.string().nullable().meta({
		description:
			'Why Snapflow paused the machine; only Snapflow can resume it then. Null when Snapflow has not paused it',
	}),
	draining: z.boolean().meta({
		description: 'Whether the machine is draining existing workloads',
		example: false,
	}),
	serviceHealth: z.array(machineServiceHealthSchema).optional().meta({
		description: 'Health reported by services required by the machine',
	}),
	runtimeCapabilities: machineRuntimeCapabilitiesSchema
		.optional()
		.meta({ description: MACHINE_DESCRIPTIONS.runtimeCapabilities }),
	updateStatus: machineUpdateStatusSchema.optional().meta({
		description: 'Last update transaction state reported by this machine',
	}),
	diagnostics: machineDiagnosticsSchema.nullable().meta({
		description:
			'The latest `snapflow doctor` checks the machine ran; null until it reports them',
	}),
	paymentHolds: machinePaymentHoldsSchema.nullable().meta({
		description:
			'Sandboxes the machine paused until their customers pay, as it last reported them; null until it reports them and for a host whose organization is suspended',
	}),
	localBenchmark: machineLocalBenchmarkSchema.nullable().meta({
		description:
			'The latest `snapflow doctor --benchmark` report; null until one is run',
	}),
	gpuCards: z.array(machineGpuCardSchema).meta({
		description: 'The NVIDIA GPUs the machine last reported',
	}),
	gpuOfferProblem: gpuOfferProblemSchema.nullable().meta({
		description:
			'Why the machine is offered without its GPUs; null when nothing is wrong or it has none',
	}),
	hostPresent: hostPresentSchema,
	hostSettings: machineHostSettingsSchema.meta({
		description:
			'The settings the host manages for the machine; the machine applies them, and the platform starts its release updates inside the maintenance window',
	}),
	enrollmentKeyId: z.uuid().nullable().meta({
		description:
			'The enrollment key that last enrolled the machine; it stays set after the key is revoked',
	}),
	createdAt: z.iso.datetime().meta({
		description: 'The creation timestamp of the machine',
		example: TIMESTAMP_EXAMPLE,
	}),
	updatedAt: z.iso.datetime().meta({
		description: 'The last update timestamp of the machine',
		example: TIMESTAMP_EXAMPLE,
	}),
	appVersion: z.string().optional().meta({
		description: 'The machine release version',
		example: MACHINE_APP_VERSION_EXAMPLE,
	}),
});

export const machineSchema = contract('Machine', machineFields);

export type MachineDto = z.input<typeof machineSchema>;

export function toMachineDto(machine: Machine): MachineDto {
	return {
		id: machine.id,
		organizationId: machine.organizationId,
		identityKeyId: machine.identityKeyId ?? undefined,
		cpu: machine.cpu,
		allocatableMemoryMiB: machine.allocatableMemoryMiB,
		vmMemoryOverheadMiB: machine.vmMemoryOverheadMiB,
		vcpuGranularity: machine.vcpuGranularity,
		sharesCoresAcrossTeams: machine.sharesCoresAcrossTeams,
		disk: machine.diskGiB,
		currentCpuUsagePercentage: machine.currentCpuUsagePercentage,
		currentMemoryUsagePercentage: machine.currentMemoryUsagePercentage,
		currentDiskUsagePercentage: machine.currentDiskUsagePercentage,
		currentAllocatedCpu: machine.currentAllocatedCpu,
		currentAllocatedMemoryMiB: machine.currentAllocatedMemoryMiB,
		currentAllocatedDiskGiB: machine.currentAllocatedDiskGiB,
		currentSnapshotCount: machine.currentSnapshotCount,
		currentStartedWorkloads: machine.currentStartedWorkloads,
		location: toLocationDto(machine),
		name: machine.name,
		state: machine.state,
		readinessReason: machine.readinessReason ?? undefined,
		lastChecked: toIsoStringOrUndefined(machine.lastChecked),
		unschedulable: machine.unschedulable,
		staffPauseReason: machine.staffPause?.reason ?? null,
		draining: machine.draining,
		serviceHealth: machine.serviceHealth ?? undefined,
		runtimeCapabilities: machine.runtimeCapabilities ?? undefined,
		updateStatus: machine.updateStatus ?? undefined,
		diagnostics: machine.report.diagnostics,
		paymentHolds: machine.report.paymentHolds,
		localBenchmark: machine.report.localBenchmark,
		gpuCards: toMachineGpuCardDtos(machine),
		gpuOfferProblem: gpuOfferProblem(machine.gpuCards),
		hostPresent: machine.hostPresent,
		hostSettings: machineHostSettings(machine.hostSettings),
		enrollmentKeyId: machine.enrollmentKeyId,
		createdAt: machine.createdAt.toISOString(),
		updatedAt: machine.updatedAt.toISOString(),
		appVersion: machine.appVersion ?? undefined,
	};
}

export const machineListQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	location: locationCode.optional().meta({
		description:
			'Only machines in this continent (e.g. europe) or ISO 3166-1 alpha-2 country (e.g. DE)',
	}),
	enrollmentKeyId: z.uuid().optional().meta({
		description: 'Only machines this enrollment key last enrolled',
	}),
});

export type MachineListQueryDto = z.output<typeof machineListQuerySchema>;
