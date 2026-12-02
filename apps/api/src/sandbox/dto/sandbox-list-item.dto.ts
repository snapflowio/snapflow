/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { LocationDto } from '../../location/dto/location.dto';
import { GpuType } from '../../machine/enums/gpu-type.enum';
import type { VoucherLimit } from '../../settlement/enums/voucher-limit.enum';
import { BackupState } from '../../volume/enums/backup-state.enum';
import {
	DEFAULT_SANDBOX_OS_USER,
	EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
	SANDBOX_OS_USER_DESCRIPTION,
} from '../constants/sandbox.constants';
import { Sandbox } from '../entities/sandbox.entity';
import { SandboxClass } from '../enums/sandbox-class.enum';
import { SandboxDesiredState } from '../enums/sandbox-desired-state.enum';
import { SandboxMode } from '../enums/sandbox-mode.enum';
import { SandboxState } from '../enums/sandbox-state.enum';
import { deriveSandboxResponseState } from '../utils/sandbox-response-state.util';
import {
	PAUSE_REASON_PROPERTY,
	PAUSED_FOR_PAYMENT_PROPERTY,
} from './sandbox-payment-hold.properties';

@ApiSchema({ name: 'SandboxListItem' })
export class SandboxListItemDto {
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
		description:
			'Where the machine the sandbox is placed on is; null before placement or while the machine location is unknown',
		type: LocationDto,
		nullable: true,
	})
	location: LocationDto | null;

	@ApiPropertyOptional({
		description: 'The machine ID of the sandbox',
		example: 'machine123',
		required: false,
	})
	machineId?: string;

	@ApiPropertyOptional({
		description: 'The class of the sandbox',
		enum: SandboxClass,
		enumName: 'SandboxClass',
		example: Object.values(SandboxClass)[0],
		required: false,
	})
	sandboxClass?: SandboxClass;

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
		description: 'The snapshot used for the sandbox',
		example: 'snapflowio/sandbox:latest',
	})
	snapshot?: string;

	@ApiProperty({
		description: SANDBOX_OS_USER_DESCRIPTION,
		example: DEFAULT_SANDBOX_OS_USER,
	})
	user: string;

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
		description: 'Whether the sandbox error is recoverable.',
		example: true,
		required: false,
	})
	recoverable?: boolean;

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

	@ApiProperty({
		description: 'Labels for the sandbox',
		type: 'object',
		additionalProperties: { type: 'string' },
		example: { environment: 'dev', team: 'backend' },
	})
	labels: { [key: string]: string };

	@ApiPropertyOptional({
		description: 'The state of the backup',
		enum: BackupState,
		enumName: 'BackupState',
		example: Object.values(BackupState)[0],
		required: false,
	})
	backupState?: BackupState;

	@ApiPropertyOptional({
		description: 'Auto-stop interval in minutes (0 means disabled)',
		example: 30,
		required: false,
	})
	autoStopInterval?: number;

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
		description: 'The version of the daemon running in the sandbox',
		example: '1.0.0',
		required: false,
	})
	daemonVersion?: string;

	static from(sandbox: Sandbox): SandboxListItemDto {
		return {
			id: sandbox.id,
			organizationId: sandbox.organizationId,
			name: sandbox.name,
			mode: sandbox.mode,
			location: LocationDto.from(sandbox),
			machineId: sandbox.machineId ?? undefined,
			sandboxClass: sandbox.sandboxClass,
			state: deriveSandboxResponseState(sandbox.state, sandbox.desiredState),
			desiredState: sandbox.desiredState,
			pausedForPayment: sandbox.pausedForPayment,
			pauseReason: sandbox.paymentHoldLimit,
			snapshot: sandbox.snapshot ?? undefined,
			user: sandbox.osUser,
			errorReason: sandbox.errorReason ?? undefined,
			stopReason: sandbox.stopReason ?? undefined,
			recoverable: sandbox.recoverable,
			cpu: sandbox.cpu,
			gpu: sandbox.gpu,
			gpuType: sandbox.gpuType ?? undefined,
			memory: sandbox.mem,
			disk: sandbox.disk,
			labels: sandbox.labels ?? {},
			backupState: sandbox.backupState,
			autoStopInterval: sandbox.autoStopInterval,
			autoArchiveInterval: sandbox.autoArchiveInterval,
			autoDeleteInterval: sandbox.autoDeleteInterval,
			createdAt: sandbox.createdAt.toISOString(),
			updatedAt: sandbox.updatedAt.toISOString(),
			lastActivityAt: sandbox.lastActivityAt?.lastActivityAt.toISOString(),
			daemonVersion: sandbox.daemonVersion ?? undefined,
		};
	}
}
