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
import { sandboxTerminationSchema } from '@snapflow/schemas/sandbox/schemas/sandbox-termination.schema';
import { sandboxWorkloadSchema } from '@snapflow/schemas/sandbox/schemas/sandbox-workload.schema';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { flag } from '../../common/dto/fields/boolean.field';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrUndefined } from '../../common/utils/time.util';
import { locationSchema, toLocationDto } from '../../location/dto/location.dto';
import { GpuType, gpuTypeSchema } from '../../machine/enums/gpu-type.enum';
import { voucherLimitSchema } from '../../settlement/enums/voucher-limit.enum';
import {
	type BuildInfoDto,
	buildInfoSchema,
	toBuildInfoDto,
} from '../../snapshot/dto/build-info.dto';
import {
	BackupState,
	backupStateSchema,
} from '../../volume/enums/backup-state.enum';
import {
	EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
	EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES,
	SANDBOX_IMAGE_OS_USER_DESCRIPTION,
	SANDBOX_OS_USER_EXAMPLE,
} from '../constants/sandbox.constants';
import type { Sandbox } from '../entities/sandbox.entity';
import { sandboxCapabilitySchema } from '../enums/sandbox-capability.enum';
import {
	SandboxDesiredState,
	sandboxDesiredStateSchema,
} from '../enums/sandbox-desired-state.enum';
import { SandboxMode, sandboxModeSchema } from '../enums/sandbox-mode.enum';
import { SandboxState, sandboxStateSchema } from '../enums/sandbox-state.enum';
import { expectedStartSeconds } from '../utils/runtime/expected-start.util';
import { deriveSandboxResponseState } from '../utils/sandbox-response-state.util';
import { sandboxTermination } from '../utils/state/sandbox-termination.util';
import {
	domainAllowList,
	networkAllowList,
} from './fields/network-policy.field';
import {
	sandboxPlacementSchema,
	toSandboxPlacementDto,
} from './sandbox-placement.dto';
import { sandboxVolumeSchema } from './sandbox-volume.dto';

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
	mode: sandboxModeSchema.meta({ example: SandboxMode.EPHEMERAL }),
	capabilities: z.array(sandboxCapabilitySchema).meta({
		description: 'Guest platform capabilities enabled for the sandbox.',
	}),
	snapshot: z.string().optional().meta({
		description: 'The snapshot used for the sandbox',
		example: 'snapflowio/sandbox:latest',
	}),
	user: z.string().optional().meta({
		description: SANDBOX_IMAGE_OS_USER_DESCRIPTION,
		example: SANDBOX_OS_USER_EXAMPLE,
	}),
	env: stringRecord.meta({
		description: 'Environment variables for the sandbox',
		example: { NODE_ENV: 'production' },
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
	placement: sandboxPlacementSchema.meta({
		description: 'Where the sandbox may run',
	}),
	location: locationSchema.nullable().meta({
		description:
			'Where the machine the sandbox is placed on is; null before placement or while the machine location is unknown',
	}),
	cpu: z
		.int()
		.meta({ description: 'The CPU quota for the sandbox', example: 2 }),
	gpu: z
		.int()
		.meta({ description: 'The GPU quota for the sandbox', example: 0 }),
	gpuType: gpuTypeSchema.optional().meta({
		description: 'The GPU type assigned to the sandbox',
		example: GpuType.H100,
	}),
	memory: z.int().meta({
		description: 'The memory quota for the sandbox',
		example: 4,
	}),
	disk: z
		.int()
		.meta({ description: 'The disk quota for the sandbox', example: 10 }),
	state: sandboxStateSchema.optional().meta({
		description: 'The state of the sandbox',
		example: SandboxState.CREATING,
	}),
	desiredState: sandboxDesiredStateSchema.optional().meta({
		description: 'The desired state of the sandbox',
		example: SandboxDesiredState.DESTROYED,
	}),
	pausedForPayment: flag(
		'Whether Snapflow paused the sandbox because its vouchers stopped covering its usage; it resumes once they cover it again'
	),
	pauseReason: voucherLimitSchema.nullable().meta({
		description:
			'Why the vouchers of a sandbox paused for payment stopped covering it: automatic payments off, revoked, stopping, expired, out of scope, their hourly or total limit, the escrow balance, the monthly spend limit, or a host payment key that was replaced; null while the sandbox is not paused for payment or once vouchers flow again',
	}),
	errorReason: z.string().optional().meta({
		description: 'The error reason of the sandbox',
		example: 'The sandbox is not running',
	}),
	termination: sandboxTerminationSchema.optional().meta({
		description:
			'How the workload of the sandbox last ended: the reason, exit code, signal, restarts and whether it hit the restart limit. Cleared when the sandbox starts again.',
	}),
	workload: sandboxWorkloadSchema.optional().meta({
		description:
			'How the sandbox stops, restarts, saves and checks the readiness of its workload',
	}),
	workloadReady: z.boolean().meta({
		description:
			'Whether the started sandbox reports its workload ready; false while it is not started or its readiness check has not passed',
	}),
	preemptedAt: z.iso.datetime().optional().meta({
		description:
			'When an on-demand sandbox took the capacity of this interruptible sandbox; it is stopped and archived, and cleared when the sandbox starts again',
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
	volumes: z.array(sandboxVolumeSchema).optional().meta({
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
	linkedSandboxId: z.string().optional().meta({
		description:
			'ID of the sandbox this sandbox is linked to. When set, the sandbox is co-located on the same machine as the linked sandbox.',
		example: 'sandbox123',
	}),
});

export const sandboxSchema = contract('Sandbox', sandboxFields);

export type SandboxDto = z.input<typeof sandboxSchema>;

function buildInfoSummary(sandbox: Sandbox): BuildInfoDto | undefined {
	const { buildInfo } = sandbox;
	if (!buildInfo || !wrap(buildInfo).isInitialized()) {
		return undefined;
	}
	return toBuildInfoDto(buildInfo);
}

export function toSandboxDto(sandbox: Sandbox): SandboxDto {
	return {
		id: sandbox.id,
		organizationId: sandbox.organizationId,
		name: sandbox.name,
		mode: sandbox.mode,
		capabilities: sandbox.capabilities,
		location: toLocationDto(sandbox),
		snapshot: sandbox.snapshot ?? sandbox.sourceImage ?? undefined,
		user: sandbox.osUser ?? undefined,
		env: sandbox.env,
		cpu: sandbox.cpu,
		gpu: sandbox.gpu,
		gpuType: sandbox.gpuType ?? undefined,
		memory: sandbox.mem,
		disk: sandbox.disk,
		networkBlockAll: sandbox.networkBlockAll,
		networkAllowList: sandbox.networkAllowList ?? undefined,
		domainAllowList: sandbox.domainAllowList ?? undefined,
		egressBandwidthBps: sandbox.egressBandwidthBps,
		networkThrottleBandwidthBps: sandbox.networkThrottleBandwidthBps,
		networkThrottleConnectionsPerSecond:
			sandbox.networkThrottleConnectionsPerSecond,
		placement: toSandboxPlacementDto(sandbox),
		labels: sandbox.labels ?? {},
		volumes: sandbox.volumes,
		state: deriveSandboxResponseState(sandbox.state, sandbox.desiredState),
		desiredState: sandbox.desiredState,
		pausedForPayment: sandbox.pausedForPayment,
		pauseReason: sandbox.paymentHoldLimit,
		errorReason: sandbox.errorReason ?? undefined,
		termination: sandboxTermination(sandbox),
		workload: sandbox.workload ?? undefined,
		workloadReady: sandbox.workloadReady,
		preemptedAt: toIsoStringOrUndefined(sandbox.preemptedAt),
		recoverable: sandbox.recoverable,
		backupState: sandbox.backupState,
		backupErrorReason: sandbox.backupErrorReason ?? undefined,
		backupCreatedAt: toIsoStringOrUndefined(sandbox.lastBackupAt),
		autoStopInterval: sandbox.autoStopInterval,
		autoArchiveInterval: sandbox.autoArchiveInterval,
		autoDeleteInterval: sandbox.autoDeleteInterval,
		expectedStartSeconds: expectedStartSeconds(sandbox.state, sandbox.disk),
		createdAt: sandbox.createdAt.toISOString(),
		updatedAt: sandbox.updatedAt.toISOString(),
		lastActivityAt: toIsoStringOrUndefined(
			sandbox.lastActivityAt?.lastActivityAt
		),
		buildInfo: buildInfoSummary(sandbox),
		daemonVersion: sandbox.daemonVersion ?? undefined,
		machineId: sandbox.machineId ?? undefined,
		linkedSandboxId: sandbox.linkedSandboxId ?? undefined,
	};
}

export const sandboxPageSchema = cursorPage('SandboxPage', sandboxSchema);

export type SandboxPageDto = z.input<typeof sandboxPageSchema>;
