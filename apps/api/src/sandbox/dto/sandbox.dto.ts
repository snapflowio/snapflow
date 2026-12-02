/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { wrap } from '@mikro-orm/core';
import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { LocationDto } from '../../location/dto/location.dto';
import { GpuType } from '../../machine/enums/gpu-type.enum';
import { sandboxPlacementDto } from '../../placement/utils/sandbox-placement.util';
import { VoucherLimit } from '../../settlement/enums/voucher-limit.enum';
import { BuildInfoDto } from '../../snapshot/dto/build-info.dto';
import { BackupState } from '../../volume/enums/backup-state.enum';
import { NETWORK_ALLOW_LIST_EXAMPLE } from '../constants/network.constants';
import {
	DEFAULT_SANDBOX_OS_USER,
	EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
	SANDBOX_OS_USER_DESCRIPTION,
} from '../constants/sandbox.constants';
import { Sandbox } from '../entities/sandbox.entity';
import { SandboxCapability } from '../enums/sandbox-capability.enum';
import { SandboxClass } from '../enums/sandbox-class.enum';
import { SandboxDesiredState } from '../enums/sandbox-desired-state.enum';
import { SandboxMode } from '../enums/sandbox-mode.enum';
import { SandboxState } from '../enums/sandbox-state.enum';
import { expectedStartSeconds } from '../utils/runtime/expected-start.util';
import { deriveSandboxResponseState } from '../utils/sandbox-response-state.util';
import {
	PAUSE_REASON_PROPERTY,
	PAUSED_FOR_PAYMENT_PROPERTY,
} from './sandbox-payment-hold.properties';
import { SandboxPlacementDto } from './sandbox-placement.dto';
import { SandboxVolume } from './sandbox-volume.dto';

function isoTimestamp(value: Date | null | undefined): string | undefined {
	return value ? new Date(value).toISOString() : undefined;
}

function buildInfoSummary(sandbox: Sandbox): BuildInfoDto | undefined {
	const { buildInfo } = sandbox;
	if (!buildInfo || !wrap(buildInfo).isInitialized()) {
		return undefined;
	}
	return {
		dockerfileContent: buildInfo.dockerfileContent ?? undefined,
		contextHashes: buildInfo.contextHashes ?? undefined,
		createdAt: buildInfo.createdAt,
		updatedAt: buildInfo.updatedAt,
		snapshotRef: buildInfo.snapshotRef,
	};
}

@ApiSchema({ name: 'Sandbox' })
export class SandboxDto {
	@ApiProperty({
		description: 'The ID of the sandbox',
		example: 'sandbox123',
	})
	id: string;

	@ApiProperty({
		description: 'The ID of the organization that owns the sandbox',
		example: '123e4567-e89b-12d3-a456-426614174000',
	})
	organizationId: string;

	@ApiProperty({
		description: 'The name of the sandbox',
		example: 'MySandbox',
	})
	name: string;

	@ApiProperty({
		description:
			'Immutable workload mode. Ephemeral workloads use Firecracker; standard workloads use Cloud Hypervisor.',
		enum: SandboxMode,
		enumName: 'SandboxMode',
		example: SandboxMode.EPHEMERAL,
	})
	mode: SandboxMode;

	@ApiProperty({
		description: 'Guest platform capabilities enabled for the sandbox.',
		enum: SandboxCapability,
		enumName: 'SandboxCapability',
		isArray: true,
	})
	capabilities: SandboxCapability[];

	@ApiPropertyOptional({
		description: 'The snapshot used for the sandbox',
		example: 'snapflowio/sandbox:latest',
	})
	snapshot?: string;

	@ApiProperty({
		description: SANDBOX_OS_USER_DESCRIPTION,
		example: DEFAULT_SANDBOX_OS_USER,
	})
	user: string;

	@ApiProperty({
		description: 'Environment variables for the sandbox',
		type: 'object',
		additionalProperties: { type: 'string' },
		example: { NODE_ENV: 'production' },
	})
	env: Record<string, string>;

	@ApiProperty({
		description: 'Labels for the sandbox',
		type: 'object',
		additionalProperties: { type: 'string' },
		example: { environment: 'dev', team: 'backend' },
	})
	labels: { [key: string]: string };

	@ApiProperty({
		description: 'Whether to block all network access for the sandbox',
		example: false,
	})
	networkBlockAll: boolean;

	@ApiPropertyOptional({
		description:
			'Comma-separated list of allowed CIDR network addresses for the sandbox',
		example: NETWORK_ALLOW_LIST_EXAMPLE,
	})
	networkAllowList?: string;

	@ApiPropertyOptional({
		description: 'Comma-separated list of allowed domains for the sandbox',
		example: 'example.com,*.snapflow.io',
	})
	domainAllowList?: string;

	@ApiPropertyOptional({
		description: 'Maximum egress bandwidth in bits per second',
		nullable: true,
		type: Number,
	})
	egressBandwidthBps?: number | null;

	@ApiPropertyOptional({
		description:
			'Fair-use egress limit in bits per second, set while the monthly egress cap is exceeded',
		nullable: true,
		type: Number,
	})
	networkThrottleBandwidthBps?: number | null;

	@ApiPropertyOptional({
		description:
			'New outbound connections per second the sandbox may open while it is throttled for abuse',
		nullable: true,
		type: 'integer',
	})
	networkThrottleConnectionsPerSecond?: number | null;

	@ApiProperty({
		description: 'Where the sandbox may run',
		type: SandboxPlacementDto,
	})
	placement: SandboxPlacementDto;

	@ApiProperty({
		description:
			'Where the machine the sandbox is placed on is; null before placement or while the machine location is unknown',
		type: LocationDto,
		nullable: true,
	})
	location: LocationDto | null;

	@ApiProperty({
		description: 'The CPU quota for the sandbox',
		example: 2,
	})
	cpu: number;

	@ApiProperty({
		description: 'The GPU quota for the sandbox',
		example: 0,
	})
	gpu: number;

	@ApiPropertyOptional({
		description: 'The GPU type assigned to the sandbox',
		enum: GpuType,
		enumName: 'GpuType',
		example: GpuType.H100,
	})
	gpuType?: GpuType;

	@ApiProperty({
		description: 'The memory quota for the sandbox',
		example: 4,
	})
	memory: number;

	@ApiProperty({
		description: 'The disk quota for the sandbox',
		example: 10,
	})
	disk: number;

	@ApiPropertyOptional({
		description: 'The state of the sandbox',
		enum: SandboxState,
		enumName: 'SandboxState',
		example: Object.values(SandboxState)[0],
		required: false,
	})
	state?: SandboxState;

	@ApiPropertyOptional({
		description: 'The desired state of the sandbox',
		enum: SandboxDesiredState,
		enumName: 'SandboxDesiredState',
		example: Object.values(SandboxDesiredState)[0],
		required: false,
	})
	desiredState?: SandboxDesiredState;

	@ApiProperty(PAUSED_FOR_PAYMENT_PROPERTY)
	pausedForPayment: boolean;

	@ApiProperty(PAUSE_REASON_PROPERTY)
	pauseReason: VoucherLimit | null;

	@ApiPropertyOptional({
		description: 'The error reason of the sandbox',
		example: 'The sandbox is not running',
		required: false,
	})
	errorReason?: string;

	@ApiPropertyOptional({
		description:
			'Why the sandbox stopped when the machine stopped it without a request, for example after a crash. Cleared when the sandbox starts again.',
		example: 'the sandbox VM exited unexpectedly',
		required: false,
	})
	stopReason?: string;

	@ApiPropertyOptional({
		type: String,
		format: 'date-time',
		description:
			'When an on-demand sandbox took the capacity of this interruptible sandbox; it is stopped and archived, and cleared when the sandbox starts again',
		required: false,
	})
	preemptedAt?: Date;

	@ApiPropertyOptional({
		description: 'Whether the sandbox error is recoverable.',
		example: true,
		required: false,
	})
	recoverable?: boolean;

	@ApiPropertyOptional({
		description: 'The state of the backup',
		enum: BackupState,
		enumName: 'BackupState',
		example: Object.values(BackupState)[0],
		required: false,
	})
	backupState?: BackupState;

	@ApiPropertyOptional({
		description: 'The failure reason for the most recent backup attempt',
		example: 'Backup upload timed out',
		required: false,
	})
	backupErrorReason?: string;

	@ApiPropertyOptional({
		description: 'The creation timestamp of the last backup',
		example: '2024-10-01T12:00:00Z',
		required: false,
	})
	backupCreatedAt?: string;

	@ApiPropertyOptional({
		description: 'Auto-stop interval in minutes (0 means disabled)',
		example: 30,
		required: false,
	})
	autoStopInterval?: number;

	@ApiPropertyOptional({
		type: Number,
		nullable: true,
		description:
			'About how many seconds starting the sandbox takes now: a stopped sandbox restarts on its machine, an archived one restores from Snapflow storage first; null while it is not stopped or archived',
	})
	expectedStartSeconds?: number | null;

	@ApiPropertyOptional({
		description: 'Auto-archive interval in minutes',
		example: EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
		required: false,
	})
	autoArchiveInterval?: number;

	@ApiPropertyOptional({
		description:
			'Auto-delete interval in minutes (negative value means disabled, 0 means delete immediately upon stopping)',
		example: 30,
		required: false,
	})
	autoDeleteInterval?: number;

	@ApiPropertyOptional({
		description: 'Array of volumes attached to the sandbox',
		type: [SandboxVolume],
		required: false,
	})
	volumes?: SandboxVolume[];

	@ApiPropertyOptional({
		description: 'Build information for the sandbox',
		type: BuildInfoDto,
		required: false,
	})
	buildInfo?: BuildInfoDto;

	@ApiPropertyOptional({
		description: 'The creation timestamp of the sandbox',
		example: '2024-10-01T12:00:00Z',
		required: false,
	})
	createdAt?: string;

	@ApiPropertyOptional({
		description: 'The last update timestamp of the sandbox',
		example: '2024-10-01T12:00:00Z',
		required: false,
	})
	updatedAt?: string;

	@ApiPropertyOptional({
		description: 'The last activity timestamp of the sandbox',
		example: '2024-10-01T12:00:00Z',
		required: false,
	})
	lastActivityAt?: string;

	@ApiPropertyOptional({
		description: 'The class of the sandbox',
		enum: SandboxClass,
		enumName: 'SandboxClass',
		example: SandboxClass.LINUX_VM,
		required: false,
	})
	sandboxClass?: SandboxClass;

	@ApiPropertyOptional({
		description: 'The version of the daemon running in the sandbox',
		example: '1.0.0',
		required: false,
	})
	daemonVersion?: string;

	@ApiPropertyOptional({
		description: 'The machine ID of the sandbox',
		example: 'machine123',
		required: false,
	})
	machineId?: string;

	@ApiPropertyOptional({
		description:
			'ID of the sandbox this sandbox is linked to. When set, the sandbox is co-located on the same machine as the linked sandbox.',
		example: 'sandbox123',
		required: false,
	})
	linkedSandboxId?: string;

	static from(sandbox: Sandbox): SandboxDto {
		return {
			id: sandbox.id,
			organizationId: sandbox.organizationId,
			name: sandbox.name,
			mode: sandbox.mode,
			capabilities: sandbox.capabilities,
			location: LocationDto.from(sandbox),
			snapshot: sandbox.snapshot ?? undefined,
			user: sandbox.osUser,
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
			placement: sandboxPlacementDto(sandbox),
			labels: sandbox.labels ?? {},
			volumes: sandbox.volumes,
			state: deriveSandboxResponseState(sandbox.state, sandbox.desiredState),
			desiredState: sandbox.desiredState,
			pausedForPayment: sandbox.pausedForPayment,
			pauseReason: sandbox.paymentHoldLimit,
			errorReason: sandbox.errorReason ?? undefined,
			stopReason: sandbox.stopReason ?? undefined,
			preemptedAt: sandbox.preemptedAt ?? undefined,
			recoverable: sandbox.recoverable,
			backupState: sandbox.backupState,
			backupErrorReason: sandbox.backupErrorReason ?? undefined,
			backupCreatedAt: isoTimestamp(sandbox.lastBackupAt),
			autoStopInterval: sandbox.autoStopInterval,
			autoArchiveInterval: sandbox.autoArchiveInterval,
			autoDeleteInterval: sandbox.autoDeleteInterval,
			expectedStartSeconds: expectedStartSeconds(sandbox.state, sandbox.disk),
			sandboxClass: sandbox.sandboxClass,
			createdAt: isoTimestamp(sandbox.createdAt),
			updatedAt: isoTimestamp(sandbox.updatedAt),
			lastActivityAt: isoTimestamp(sandbox.lastActivityAt?.lastActivityAt),
			buildInfo: buildInfoSummary(sandbox),
			daemonVersion: sandbox.daemonVersion ?? undefined,
			machineId: sandbox.machineId ?? undefined,
			linkedSandboxId: sandbox.linkedSandboxId ?? undefined,
		};
	}
}
