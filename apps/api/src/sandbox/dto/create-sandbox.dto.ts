/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ApiProperty,
	ApiPropertyOptional,
	ApiSchema,
	getSchemaPath,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
	ArrayMinSize,
	IsArray,
	IsBoolean,
	IsDefined,
	IsEnum,
	IsInt,
	IsNotEmpty,
	IsNumber,
	IsOptional,
	IsString,
	Max,
	Min,
	ValidateNested,
} from 'class-validator';
import { componentRef } from '../../common/dto/api-property.bridge';
import { IsBoundedRecord } from '../../common/validators/is-bounded-record.validator';
import { IsSafeDisplayString } from '../../common/validators/is-safe-string.validator';
import { GpuType } from '../../machine/enums/gpu-type.enum';
import {
	SECRET_BINDING_SCHEMA_ID,
	type SecretBindingDto,
} from '../../secrets/dto/secret.dto';
import { SecretBindingBridgeDto } from '../../secrets/dto/secret-binding.bridge';
import { VoucherSigningMode } from '../../settlement/enums/voucher-signing-mode.enum';
import { CreateBuildInfoBridgeDto } from '../../snapshot/dto/create-build-info.bridge';
import {
	type CreateBuildInfoDto,
	createBuildInfoSchema,
} from '../../snapshot/dto/create-build-info.dto';
import {
	MAXIMUM_EGRESS_BANDWIDTH_BPS,
	MINIMUM_EGRESS_BANDWIDTH_BPS,
	NETWORK_ALLOW_LIST_EXAMPLE,
} from '../constants/network.constants';
import {
	DEFAULT_SANDBOX_CPU,
	DEFAULT_SANDBOX_DISK_GIB,
	DEFAULT_SANDBOX_MEMORY_GIB,
	DEFAULT_SANDBOX_OS_USER,
	EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
	MAXIMUM_ARCHIVE_INTERVAL_MINUTES,
	ORGANIZATION_ARCHIVE_INTERVAL_MINUTES,
	SANDBOX_ENV_LIMITS,
	SANDBOX_LABEL_LIMITS,
	SANDBOX_OS_USER_DESCRIPTION,
} from '../constants/sandbox.constants';
import { SandboxCapability } from '../enums/sandbox-capability.enum';
import { SandboxMode } from '../enums/sandbox-mode.enum';
import { SandboxPlacementRequestDto } from './sandbox-placement.dto';
import { SandboxVolume } from './sandbox-volume.dto';

function optionalArray(value: unknown): unknown {
	if (Array.isArray(value)) return value.length === 0 ? undefined : value;
	if (value === undefined || value === null) return value;
	return [value];
}

@ApiSchema({ name: 'CreateSandbox' })
export class CreateSandboxDto {
	@ApiPropertyOptional({
		description:
			'The name of the sandbox. If not provided, the sandbox ID will be used as the name',
		example: 'MySandbox',
	})
	@IsOptional()
	@IsString()
	@IsSafeDisplayString()
	name?: string;

	@ApiProperty({
		description:
			'Immutable workload mode. Ephemeral sandboxes are deleted when they stop; standard sandboxes are kept and backed up.',
		enum: SandboxMode,
		enumName: 'SandboxMode',
		example: SandboxMode.EPHEMERAL,
	})
	@IsDefined()
	@IsEnum(SandboxMode)
	mode: SandboxMode;

	@ApiPropertyOptional({
		description:
			'Guest platform capabilities to activate. Desktop also activates developer tools.',
		enum: SandboxCapability,
		enumName: 'SandboxCapability',
		isArray: true,
		example: [SandboxCapability.DESKTOP],
	})
	@IsOptional()
	@IsArray()
	@IsEnum(SandboxCapability, { each: true })
	capabilities?: SandboxCapability[];

	@ApiPropertyOptional({
		description: 'The ID or name of the snapshot used for the sandbox',
		example: 'ubuntu-4vcpu-8ram-100gb',
	})
	@IsOptional()
	@IsString()
	snapshot?: string;

	@ApiPropertyOptional({
		description: SANDBOX_OS_USER_DESCRIPTION,
		example: DEFAULT_SANDBOX_OS_USER,
		default: DEFAULT_SANDBOX_OS_USER,
	})
	@IsOptional()
	@IsString()
	@IsNotEmpty()
	user?: string;

	@ApiPropertyOptional({
		description: 'Environment variables for the sandbox',
		type: 'object',
		additionalProperties: { type: 'string' },
		example: { NODE_ENV: 'production' },
	})
	@IsOptional()
	@IsBoundedRecord(SANDBOX_ENV_LIMITS)
	env?: { [key: string]: string };

	@ApiPropertyOptional({
		description:
			'Platform-managed secret bindings exposed as environment variables to every sandbox process. Values are resolved only for transient machine delivery.',
		type: 'array',
		items: { $ref: getSchemaPath(SECRET_BINDING_SCHEMA_ID) },
	})
	@IsOptional()
	@IsArray()
	@ValidateNested({ each: true })
	@Type(() => SecretBindingBridgeDto)
	secretEnv?: SecretBindingDto[];

	@ApiPropertyOptional({
		description: 'Labels for the sandbox',
		type: 'object',
		additionalProperties: { type: 'string' },
		example: { environment: 'dev', team: 'backend' },
	})
	@IsOptional()
	@IsBoundedRecord(SANDBOX_LABEL_LIMITS)
	labels?: { [key: string]: string };

	@ApiPropertyOptional({
		description: 'Whether to block all network access for the sandbox',
		example: false,
	})
	@IsOptional()
	@IsBoolean()
	networkBlockAll?: boolean;

	@ApiPropertyOptional({
		description:
			'Comma-separated list of allowed CIDR network addresses for the sandbox',
		example: NETWORK_ALLOW_LIST_EXAMPLE,
	})
	@IsOptional()
	@IsString()
	networkAllowList?: string;

	@ApiPropertyOptional({
		description: 'Comma-separated list of allowed domains for the sandbox',
		example: 'example.com,api.snapflow.io',
	})
	@IsOptional()
	@IsString()
	domainAllowList?: string;

	@ApiPropertyOptional({
		description: 'Maximum sandbox egress bandwidth in bits per second',
		example: 10_000_000,
		minimum: MINIMUM_EGRESS_BANDWIDTH_BPS,
		maximum: MAXIMUM_EGRESS_BANDWIDTH_BPS,
	})
	@IsOptional()
	@IsInt()
	@Min(MINIMUM_EGRESS_BANDWIDTH_BPS)
	@Max(MAXIMUM_EGRESS_BANDWIDTH_BPS)
	egressBandwidthBps?: number;

	@ApiPropertyOptional({
		description:
			'Where the sandbox runs: pinned to one machine, or any matching machine. Defaults to the best matching machine nearest to the caller.',
		type: SandboxPlacementRequestDto,
	})
	@IsOptional()
	@ValidateNested()
	@Type(() => SandboxPlacementRequestDto)
	placement?: SandboxPlacementRequestDto;

	@ApiPropertyOptional({
		enum: VoucherSigningMode,
		enumName: 'VoucherSigningMode',
		default: VoucherSigningMode.DELEGATED,
		description:
			"Who signs the escrow vouchers that pay for the sandbox: delegated lets Snapflow's signer sign them within the session key your funding wallet granted it; client leaves each voucher for your SDK or agent to sign",
	})
	@IsOptional()
	@IsEnum(VoucherSigningMode)
	voucherSigning?: VoucherSigningMode;

	@ApiPropertyOptional({
		description: `CPU cores allocated to the sandbox; the snapshot's, ${DEFAULT_SANDBOX_CPU} by default`,
		example: DEFAULT_SANDBOX_CPU,
		type: 'integer',
	})
	@IsOptional()
	@IsNumber()
	@Min(0)
	cpu?: number;

	@ApiPropertyOptional({
		description: 'GPU units allocated to the sandbox',
		example: 1,
		type: 'integer',
	})
	@IsOptional()
	@IsNumber()
	@Min(0)
	@Max(1)
	gpu?: number;

	@ApiPropertyOptional({
		description:
			'Preferred GPU type for the sandbox. Accepts a single value or an ordered preference list — the scheduler tries each in order and pins the sandbox to the first that has capacity.',
		enum: GpuType,
		enumName: 'GpuType',
		isArray: true,
		example: [GpuType.H100],
	})
	@IsOptional()
	@Transform(({ value }) => optionalArray(value))
	@IsArray()
	@ArrayMinSize(1)
	@IsEnum(GpuType, { each: true })
	gpuType?: GpuType[];

	@ApiPropertyOptional({
		description: `Memory allocated to the sandbox in GiB; the snapshot's, ${DEFAULT_SANDBOX_MEMORY_GIB} by default`,
		example: DEFAULT_SANDBOX_MEMORY_GIB,
		type: 'integer',
	})
	@IsOptional()
	@IsNumber()
	@Min(0)
	memory?: number;

	@ApiPropertyOptional({
		description: `Disk space allocated to the sandbox in GiB; the snapshot's, ${DEFAULT_SANDBOX_DISK_GIB} by default`,
		example: DEFAULT_SANDBOX_DISK_GIB,
		type: 'integer',
	})
	@IsOptional()
	@IsNumber()
	@Min(0)
	disk?: number;

	@ApiPropertyOptional({
		description: 'Auto-stop interval in minutes (0 means disabled)',
		example: 30,
		type: 'integer',
	})
	@IsOptional()
	@IsNumber()
	autoStopInterval?: number;

	@ApiPropertyOptional({
		description:
			"Minutes the sandbox stays stopped on its machine before it is archived; 0 uses the organization's archiveAfterStoppedDays",
		example: EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
		type: 'integer',
		minimum: ORGANIZATION_ARCHIVE_INTERVAL_MINUTES,
		maximum: MAXIMUM_ARCHIVE_INTERVAL_MINUTES,
	})
	@IsOptional()
	@IsInt()
	@Min(ORGANIZATION_ARCHIVE_INTERVAL_MINUTES)
	@Max(MAXIMUM_ARCHIVE_INTERVAL_MINUTES)
	autoArchiveInterval?: number;

	@ApiPropertyOptional({
		description:
			'Auto-delete interval in minutes (negative value means disabled, 0 means delete immediately upon stopping)',
		example: 30,
		type: 'integer',
	})
	@IsOptional()
	@IsNumber()
	autoDeleteInterval?: number;

	@ApiPropertyOptional({
		description: 'Array of volumes to attach to the sandbox',
		type: [SandboxVolume],
		required: false,
	})
	@IsOptional()
	@IsArray()
	@ValidateNested({ each: true })
	@Type(() => SandboxVolume)
	volumes?: SandboxVolume[];

	@ApiPropertyOptional({
		description: 'Build information for the sandbox',
		...componentRef(createBuildInfoSchema),
	})
	@IsOptional()
	@ValidateNested()
	@Type(() => CreateBuildInfoBridgeDto)
	buildInfo?: CreateBuildInfoDto;

	@ApiPropertyOptional({
		description:
			'ID or name of an existing sandbox to link the new sandbox to. The new sandbox will be scheduled on the same machine as the linked sandbox so a local network can be established between them. Linked sandboxes must use ephemeral mode and cannot themselves be linked to another sandbox.',
		example: 'sandbox123',
	})
	@IsOptional()
	@IsString()
	linkedSandbox?: string;
}
