/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { wrap } from '@mikro-orm/core';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { gpuTypeSchema } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import { workloadSettingsSchema } from '@snapflow/schemas/workload/schemas/workload-settings.schema';
import { workloadTerminationSchema } from '@snapflow/schemas/workload/schemas/workload-termination.schema';
import * as z from 'zod';
import {
	type BuildInfoDto,
	buildInfoSchema,
	toBuildInfoDto,
} from '../../build/dto/build-info.dto';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { flag } from '../../common/dto/fields/boolean.field';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrUndefined } from '../../common/utils/time.util';
import {
	publicLocationSchema,
	toPublicLocationDto,
} from '../../location/dto/location.dto';
import { placedMachineRuntimeSchema } from '../../machine/dto/placed-machine-runtime.dto';
import { cpuClassSchema } from '../../machine/enums/cpu-class.enum';
import { voucherLimitSchema } from '../../settlement/enums/vouchers/voucher-limit.enum';
import {
	BackupState,
	backupStateSchema,
} from '../../volume/enums/backup-state.enum';
import {
	placementSchema,
	toPlacementDto,
} from '../../workload/dto/placement.dto';
import { workloadVolumeSchema } from '../../workload/dto/workload-volume.dto';
import type { Workload } from '../../workload/entities/workload.entity';
import { guestCapabilitySchema } from '../../workload/enums/guest-capability.enum';
import {
	WorkloadDesiredState,
	workloadDesiredStateSchema,
} from '../../workload/enums/workload-desired-state.enum';
import {
	WorkloadMode,
	workloadModeSchema,
} from '../../workload/enums/workload-mode.enum';
import {
	WorkloadState,
	workloadStateSchema,
} from '../../workload/enums/workload-state.enum';
import { expectedStartSeconds } from '../../workload/utils/runtime/expected-start.util';
import { workloadTermination } from '../../workload/utils/state/workload-termination.util';
import {
	EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
	EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES,
	SANDBOX_IMAGE_OS_USER_DESCRIPTION,
	SANDBOX_OS_USER_EXAMPLE,
} from '../constants/sandbox.constants';
import type { Sandbox } from '../entities/sandbox.entity';
import { sandboxResponseState } from '../utils/sandbox-response-state.util';
import {
	domainAllowList,
	networkAllowList,
} from './fields/network-policy.field';

const stringRecord = z.record(z.string(), z.string());

function timestamp(description: string) {
	return z.iso
		.datetime()
		.optional()
		.meta({ description, example: TIMESTAMP_EXAMPLE });
}

export const sandboxFields = z.object({
	id: z.string().meta({
		description: 'The ID of the sandbox',
		example: 'sandbox123',
	}),
	organizationId: z.string().meta({
		description: 'The ID of the organization that owns the sandbox',
		example: '123e4567-e89b-12d3-a456-426614174000',
	}),
	name: z.string().meta({
		description: 'The name of the sandbox',
		example: 'MySandbox',
	}),
	environmentId: z.string().nullable().meta({
		description:
			'The project environment the sandbox belongs to; null for a sandbox outside projects',
	}),
	environment: z.object({ id: z.string(), name: z.string() }).nullable().meta({
		description: 'The environment of the sandbox; null outside projects',
	}),
	project: z.object({ id: z.string(), name: z.string() }).nullable().meta({
		description: 'The project of the sandbox; null outside projects',
	}),
	joinEnvironmentNetwork: z.boolean().meta({
		description:
			'Whether the sandbox shares the private network of its environment',
	}),
	environmentNetworkConnected: z.boolean().meta({
		description:
			'Whether the sandbox reaches the environment network now: it joins the network, is started and runs on the machine of the environment. Services reach it under its ID. Move a sandbox that is not connected to the machine of the environment.',
	}),
	mode: workloadModeSchema.meta({ example: WorkloadMode.EPHEMERAL }),
	capabilities: z.array(guestCapabilitySchema).meta({
		description: 'Guest platform capabilities enabled for the sandbox.',
	}),
	snapshot: z.string().optional().meta({
		description:
			'The snapshot the sandbox started from; omitted when it runs the default image',
		example: 'my-snapshot',
	}),
	user: z.string().optional().meta({
		description: SANDBOX_IMAGE_OS_USER_DESCRIPTION,
		example: SANDBOX_OS_USER_EXAMPLE,
	}),
	env: stringRecord.meta({
		description: 'Environment variables for the sandbox',
		example: { NODE_ENV: 'production' },
	}),
	usesSecrets: z.boolean().meta({
		description:
			'Whether the sandbox uses managed secrets; such a sandbox must be stopped before it is forked and cannot be paused',
	}),
	labels: stringRecord.meta({
		description: 'Labels for the sandbox',
		example: { environment: 'dev', team: 'backend' },
	}),
	networkBlockAll: z.boolean().meta({
		description: 'Whether to block all network access for the sandbox',
		example: false,
	}),
	networkAllowList: networkAllowList.optional(),
	domainAllowList: domainAllowList.optional(),
	egressBandwidthBps: z.number().nullable().optional().meta({
		description: 'Maximum egress bandwidth in bits per second',
	}),
	networkThrottleBandwidthBps: z.number().nullable().optional().meta({
		description:
			'Fair-use egress limit in bits per second, set while the monthly egress cap is exceeded',
	}),
	networkThrottleConnectionsPerSecond: z.int().nullable().optional().meta({
		description:
			'New outbound connections per second the sandbox may open while it is throttled for abuse',
	}),
	placement: placementSchema.meta({
		description: 'Where the sandbox may run',
	}),
	location: publicLocationSchema.nullable().meta({
		description:
			'Where the machine the sandbox is placed on is; null before placement or while the machine location is unknown',
	}),
	machineRuntime: placedMachineRuntimeSchema.nullable().meta({
		description:
			'How the machine the sandbox is on isolates it and what it supports; null while the sandbox is on no machine or the machine has not reported it',
	}),
	cpu: z
		.int()
		.meta({ description: 'The CPU quota for the sandbox', example: 2 }),
	cpuClass: cpuClassSchema,
	gpu: z
		.int()
		.meta({ description: 'The GPU quota for the sandbox', example: 0 }),
	gpuType: gpuTypeSchema.optional().meta({
		description: 'The GPU type assigned to the sandbox',
		example: 'rtx_4090',
	}),
	memory: z.int().meta({
		description: 'The memory quota for the sandbox',
		example: 4,
	}),
	disk: z
		.int()
		.meta({ description: 'The disk quota for the sandbox', example: 10 }),
	state: workloadStateSchema.optional().meta({
		description: 'The state of the sandbox',
		example: WorkloadState.CREATING,
	}),
	desiredState: workloadDesiredStateSchema.optional().meta({
		description: 'The desired state of the sandbox',
		example: WorkloadDesiredState.DESTROYED,
	}),
	pausedForPayment: flag(
		'Whether Snapflow paused the sandbox because its vouchers stopped covering its usage; it resumes once they cover it again'
	),
	pauseReason: voucherLimitSchema.nullable().meta({
		description:
			'Why the vouchers of a sandbox paused for payment stopped covering it: spending permission off, removed, turning off, expired, out of scope, its hourly or total limit, the escrow balance, the monthly spend limit, or a host payment key that was replaced; null while the sandbox is not paused for payment or once vouchers flow again',
	}),
	errorReason: z.string().optional().meta({
		description: 'The error reason of the sandbox',
		example: 'The sandbox is not running',
	}),
	termination: workloadTerminationSchema.optional().meta({
		description:
			'How the workload of the sandbox last ended: the reason, exit code, signal, restarts and whether it hit the restart limit. Cleared when the sandbox starts again.',
	}),
	workload: workloadSettingsSchema.optional().meta({
		description:
			'How the sandbox stops, restarts, saves and checks the readiness of its workload',
	}),
	workloadReady: z.boolean().meta({
		description:
			'Whether the started sandbox reports its workload ready; false while it is not started or its readiness check has not passed',
	}),
	preemptedAt: z.iso.datetime().optional().meta({
		description:
			'When on-demand work took the capacity of this interruptible sandbox, or its host stopped renting out the GPU; it is stopped and archived, and cleared when the sandbox starts again',
	}),
	recoverable: z.boolean().optional().meta({
		description: 'Whether the sandbox error is recoverable.',
		example: true,
	}),
	backupState: backupStateSchema.optional().meta({
		description: 'The state of the backup',
		example: BackupState.NONE,
	}),
	backupErrorReason: z.string().optional().meta({
		description: 'The failure reason for the most recent backup attempt',
		example: 'Backup upload timed out',
	}),
	backupCreatedAt: timestamp('The creation timestamp of the last backup'),
	autoStopInterval: z.int().optional().meta({
		description: 'Auto-stop interval in minutes (0 means disabled)',
		example: EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES,
	}),
	expectedStartSeconds: z.int().nullable().optional().meta({
		description:
			'About how many seconds starting the sandbox takes now: a stopped sandbox restarts on its machine, an archived one restores from Snapflow storage first; null while it is not stopped or archived',
	}),
	autoArchiveInterval: z.int().optional().meta({
		description: 'Auto-archive interval in minutes',
		example: EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
	}),
	autoDeleteInterval: z.int().optional().meta({
		description:
			'Auto-delete interval in minutes (negative value means disabled, 0 means delete immediately upon stopping)',
		example: EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES,
	}),
	volumes: z.array(workloadVolumeSchema).optional().meta({
		description: 'Array of volumes attached to the sandbox',
	}),
	buildInfo: buildInfoSchema.optional().meta({
		description: 'Build information for the sandbox',
	}),
	createdAt: timestamp('The creation timestamp of the sandbox'),
	updatedAt: timestamp('The last update timestamp of the sandbox'),
	lastActivityAt: timestamp('The last activity timestamp of the sandbox'),
	daemonVersion: z.string().optional().meta({
		description: 'The version of the daemon running in the sandbox',
		example: '1.0.0',
	}),
	machineId: z.string().optional().meta({
		description: 'The machine ID of the sandbox',
		example: 'machine123',
	}),
});

export const sandboxSchema = contract('Sandbox', sandboxFields);

export type SandboxDto = z.input<typeof sandboxSchema>;

function buildInfoSummary(workload: Workload): BuildInfoDto | undefined {
	const { buildInfo } = workload;
	if (!buildInfo || !wrap(buildInfo).isInitialized()) {
		return undefined;
	}
	return toBuildInfoDto(buildInfo);
}

function latest(first: Date, second: Date): Date {
	return first > second ? first : second;
}

function environmentFields({
	environmentId,
	environment,
	joinEnvironmentNetwork,
	workload,
}: Sandbox): Pick<
	SandboxDto,
	| 'environmentId'
	| 'environment'
	| 'project'
	| 'joinEnvironmentNetwork'
	| 'environmentNetworkConnected'
> {
	return {
		environmentId,
		environment: environment && { id: environment.id, name: environment.name },
		project: environment?.project ?? null,
		joinEnvironmentNetwork,
		environmentNetworkConnected:
			joinEnvironmentNetwork &&
			workload.state === WorkloadState.STARTED &&
			workload.machineId != null &&
			workload.machineId === environment?.machineId,
	};
}

export function toSandboxDto(sandbox: Sandbox): SandboxDto {
	const { workload } = sandbox;
	return {
		id: sandbox.id,
		organizationId: sandbox.organizationId,
		name: sandbox.name,
		...environmentFields(sandbox),
		mode: workload.mode,
		capabilities: workload.capabilities,
		location: toPublicLocationDto(workload),
		machineRuntime: workload.machineRuntime,
		snapshot: workload.snapshot ?? undefined,
		user: workload.osUser ?? undefined,
		env: workload.env,
		usesSecrets: sandbox.usesSecrets,
		cpu: workload.cpu,
		cpuClass: workload.cpuClass,
		gpu: workload.gpu,
		gpuType: workload.gpuType ?? undefined,
		memory: workload.mem,
		disk: workload.disk,
		networkBlockAll: workload.networkBlockAll,
		networkAllowList: workload.networkAllowList ?? undefined,
		domainAllowList: workload.domainAllowList ?? undefined,
		egressBandwidthBps: workload.egressBandwidthBps,
		networkThrottleBandwidthBps: workload.networkThrottleBandwidthBps,
		networkThrottleConnectionsPerSecond:
			workload.networkThrottleConnectionsPerSecond,
		placement: toPlacementDto(workload),
		labels: sandbox.labels,
		volumes: workload.volumes,
		state: sandboxResponseState(sandbox),
		desiredState: workload.desiredState,
		pausedForPayment: workload.pausedForPayment,
		pauseReason: workload.paymentHoldLimit,
		errorReason: workload.errorReason ?? undefined,
		termination: workloadTermination(workload),
		workload: workload.processSettings ?? undefined,
		workloadReady: workload.workloadReady,
		preemptedAt: toIsoStringOrUndefined(workload.preemptedAt),
		recoverable: workload.recoverable,
		backupState: workload.backupState,
		backupErrorReason: workload.backupErrorReason ?? undefined,
		backupCreatedAt: toIsoStringOrUndefined(workload.lastBackupAt),
		autoStopInterval: sandbox.autoStopInterval,
		autoArchiveInterval: sandbox.autoArchiveInterval,
		autoDeleteInterval: sandbox.autoDeleteInterval,
		expectedStartSeconds: expectedStartSeconds(workload.state, workload.disk),
		createdAt: sandbox.createdAt.toISOString(),
		updatedAt: latest(sandbox.updatedAt, workload.updatedAt).toISOString(),
		lastActivityAt: toIsoStringOrUndefined(
			workload.lastActivityAt?.lastActivityAt
		),
		buildInfo: buildInfoSummary(workload),
		daemonVersion: workload.daemonVersion ?? undefined,
		machineId: workload.machineId ?? undefined,
	};
}

export const sandboxPageSchema = cursorPage('SandboxPage', sandboxSchema);

export type SandboxPageDto = z.input<typeof sandboxPageSchema>;
