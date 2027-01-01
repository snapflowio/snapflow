/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { BigIntType, DecimalType, type Rel } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Enum,
	Formula,
	Index,
	ManyToOne,
	OneToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import type { GpuType } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import {
	DEFAULT_WORKLOAD_CPU,
	DEFAULT_WORKLOAD_DISK_GIB,
	DEFAULT_WORKLOAD_GPU,
	DEFAULT_WORKLOAD_MEMORY_GIB,
} from '@snapflow/schemas/workload/constants/workload.constants';
import { WorkloadTerminationReason } from '@snapflow/schemas/workload/enums/workload-termination-reason.enum';
import type { WorkloadSettings } from '@snapflow/schemas/workload/schemas/workload-settings.schema';
import {
	WORKLOAD_TERMINATION_MESSAGE_LENGTH,
	WORKLOAD_TERMINATION_SIGNAL_LENGTH,
} from '@snapflow/schemas/workload/schemas/workload-termination.schema';
import { ApiKey } from '../../auth/entities/api-key.entity';
import { BuildInfo } from '../../build/entities/build-info.entity';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { GEO_COORDINATE_COLUMN } from '../../location/entities/location.columns';
import type { Continent } from '../../location/enums/continent.enum';
import type { WorkloadDirectives } from '../../machine/dto/contract/workload-desired-state.dto';
import type { WorkloadSpec } from '../../machine/dto/contract/workload-spec.dto';
import type { PlacedMachineRuntimeDto } from '../../machine/dto/placed-machine-runtime.dto';
import { Machine } from '../../machine/entities/machine.entity';
import { CpuClass } from '../../machine/enums/cpu-class.enum';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';
import { MARKETPLACE_MONEY_COLUMN_TYPE } from '../../marketplace/constants/marketplace.constants';
import { MachineCategory } from '../../marketplace/enums/machine-category.enum';
import { MachineTier } from '../../marketplace/enums/machine-tier.enum';
import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import { Organization } from '../../organization/entities/organization.entity';
import type { VoucherLimit } from '../../settlement/enums/vouchers/voucher-limit.enum';
import { BackupState } from '../../volume/enums/backup-state.enum';
import {
	ERROR_RECOVERY_TARGETS,
	ERRORED_WORKLOAD_STATES,
	RESTING_STATE_BY_DESIRED_STATE,
	SYNCHRONIZATION_TERMINAL_STATES,
} from '../constants/workload-state-machine.constants';
import type { WorkloadVolumeDto } from '../dto/workload-volume.dto';
import { GuestCapability } from '../enums/guest-capability.enum';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadLifecycle } from '../enums/workload-lifecycle.enum';
import { WorkloadMode } from '../enums/workload-mode.enum';
import { WorkloadOwnerKind } from '../enums/workload-owner-kind.enum';
import { WorkloadState } from '../enums/workload-state.enum';
import {
	machineRuntimeSql,
	paymentHoldLimitSql,
	placedMachineLocationSql,
	workloadReadySql,
} from '../queries/workload-formula.query';
import type { ImageRegistries } from '../types/image-registries.types';
import type { WorkloadStopIntent } from '../types/workload-stop.types';
import type { RequestedResources } from '../utils/runtime/requested-resources.util';
import { awaitsAutomaticRestart } from '../utils/state/automatic-restart.util';
import { getWorkloadInvariantChanges } from '../utils/state/workload-invariants.util';
import { assertWorkloadDesiredStateAcceptsState } from '../utils/state/workload-state-validation.util';
import { WorkloadLastActivity } from './workload-last-activity.entity';

@Entity({ tableName: 'workload' })
@Index({
	name: 'IDX_workload_owner',
	properties: ['ownerKind', 'ownerId'],
})
@Index({
	name: 'IDX_workload_deployment',
	properties: ['deploymentId'],
	where: '"deploymentId" is not null',
})
@Index({
	name: 'UQ_workload_id_organization',
	expression:
		'create unique index "UQ_workload_id_organization" on "workload" ("id", "organizationId")',
})
@Index({
	name: 'IDX_workload_preempted',
	properties: ['preemptedAt'],
	where: '"preemptedAt" is not null',
})
@Index({
	name: 'IDX_workload_funds_stopped',
	properties: ['organizationId'],
	where: '"fundsStoppedAt" is not null',
})
@Index({ name: 'workload_state_idx', properties: ['state'] })
@Index({ name: 'workload_desiredstate_idx', properties: ['desiredState'] })
@Index({ name: 'workload_snapshot_idx', properties: ['snapshot'] })
@Index({ name: 'workload_machineid_idx', properties: ['machineId', 'id'] })
@Index({
	name: 'workload_machine_state_idx',
	properties: ['machineId', 'state'],
})
@Index({
	name: 'IDX_workload_organization_state_created',
	properties: ['organizationId', 'state', 'createdAt', 'id'],
})
@Index({
	name: 'workload_resources_idx',
	properties: ['cpu', 'mem', 'disk', 'gpu'],
})
@Index({ name: 'workload_backupstate_idx', properties: ['backupState'] })
@Index({
	name: 'workload_machine_state_desired_idx',
	properties: ['machineId', 'state', 'desiredState'],
	where: '"pending" = false',
})
@Index({
	name: 'IDX_workload_lifecycle_pending',
	properties: ['state', 'desiredState', 'id'],
	where: '"pending" = false',
})
@Index({
	name: 'IDX_workload_backup_in_progress',
	properties: ['id'],
	where: `"backupState" = '${BackupState.IN_PROGRESS}' and "desiredState" <> '${WorkloadDesiredState.DESTROYED}'`,
})
@Index({
	name: 'IDX_workload_backup_retry',
	properties: ['id'],
	where: `"backupState" = '${BackupState.ERROR}' and "desiredState" <> '${WorkloadDesiredState.DESTROYED}'`,
})
@Index({
	name: 'IDX_workload_destroyed_backup',
	properties: ['id'],
	where: `"state" = '${WorkloadState.DESTROYED}' and "backupRegistryId" is not null`,
})
@Index({
	name: 'IDX_workload_start_wait',
	properties: ['startWaitUntil'],
	where: '"startWaitUntil" is not null',
})
@Index({
	name: 'workload_active_only_idx',
	properties: ['id'],
	where:
		"\"state\" <> all (array['destroyed'::workload_state_enum, 'archived'::workload_state_enum])",
})
@Index({
	name: 'workload_pending_idx',
	properties: ['id'],
	where: '"pending" = true',
})
@Index({
	name: 'IDX_workload_pending_machine_updated',
	properties: ['machineId', 'updatedAt', 'id'],
	where: '"pending" = true',
})
@Index({
	name: 'idx_workload_recoverable',
	properties: ['id'],
	where: '"recoverable" = true',
})
@Index({
	name: 'workload_buildinfosnapshotref_idx',
	expression:
		'create index "workload_buildinfosnapshotref_idx" on "workload" ("buildInfoSnapshotRef") where "buildInfoSnapshotRef" is not null',
})
@Index({
	name: 'idx_workload_volumes_gin',
	expression:
		'create index "idx_workload_volumes_gin" on "workload" using gin ("volumes" jsonb_path_ops) where "desiredState" <> \'destroyed\'',
})
@Index({
	name: 'IDX_workload_api_key',
	properties: ['apiKeyId'],
	where: '"apiKeyId" is not null',
})
@Check({
	name: 'CHK_workload_runtime_assignment',
	expression:
		'"runtimeLifecycle" is null or ("machineId" is not null and "runtimeSpecDigest" is not null)',
})
@Check({
	name: 'CHK_workload_spec_generation',
	expression: '"specGeneration" >= 0',
})
@Check({
	name: 'CHK_workload_requested_resources',
	expression: `("state" = '${WorkloadState.RESIZING}') = ("requestedResources" is not null)`,
})
@Check({
	name: 'CHK_workload_pin',
	expression: `("placementKind" = '${PlacementKind.PINNED}') = ("pinnedMachineId" is not null)`,
})
@Check({
	name: 'CHK_workload_cpu_class',
	expression: `"cpuClass" in (${sqlValueList(CpuClass)})`,
})
@Check({
	name: 'CHK_workload_placement_kind',
	expression: `"placementKind" in (${sqlValueList(PlacementKind)})`,
})
@Check({
	name: 'CHK_workload_placement_category',
	expression: `"placementCategory" is null or "placementCategory" in (${sqlValueList(MachineCategory)})`,
})
@Check({
	name: 'CHK_workload_placement_minimum_tier',
	expression: `"placementMinimumTier" is null or "placementMinimumTier" in (${sqlValueList(MachineTier)})`,
})
@Check({
	name: 'CHK_workload_placement_minimum_gpu_memory',
	expression:
		'"placementMinimumGpuMemoryGib" is null or "placementMinimumGpuMemoryGib" > 0',
})
@Check({
	name: 'CHK_workload_max_hourly_price',
	expression:
		'"maxHourlyPriceMicroUsd" is null or "maxHourlyPriceMicroUsd" >= 0',
})
@Check({
	name: 'CHK_workload_termination',
	expression: '("terminationReason" is null) = ("terminatedAt" is null)',
})
@Check({
	name: 'CHK_workload_restart_count',
	expression: '"workloadRestartCount" >= 0',
})
export class Workload {
	@PrimaryKey({
		type: 'string',
		columnType: 'varchar',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_organization',
	})
	organizationId: string;

	@Enum({
		items: () => WorkloadOwnerKind,
		nativeEnumName: 'workload_owner_kind_enum',
		fieldName: 'ownerKind',
	})
	ownerKind: WorkloadOwnerKind;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'ownerId',
	})
	ownerId: string;

	@Property({
		type: 'string',
		columnType: 'uuid',
		fieldName: 'deploymentId',
		nullable: true,
	})
	deploymentId: string | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'replicaIndex',
		default: 0,
	})
	replicaIndex = 0;

	@Property({
		type: 'string',
		columnType: 'varchar',
	})
	name: string;

	@Formula<Workload>(placedMachineLocationSql('country'), {
		type: 'string',
		nullable: true,
	})
	country: string | null = null;

	@Formula<Workload>(placedMachineLocationSql('continent'), {
		type: 'string',
		nullable: true,
	})
	continent: Continent | null = null;

	@Formula<Workload>(placedMachineLocationSql('region'), {
		type: 'string',
		nullable: true,
	})
	region: string | null = null;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_machine',
	})
	machineId: string | null;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'prevMachineId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_prev_machine',
	})
	prevMachineId?: string | null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'placementKind',
		default: PlacementKind.FLEXIBLE,
	})
	placementKind: PlacementKind = PlacementKind.FLEXIBLE;

	@ManyToOne({
		entity: () => ApiKey,
		mapToPk: true,
		joinColumn: 'apiKeyId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_api_key',
	})
	apiKeyId: string | null = null;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'pinnedMachineId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_pinned_machine',
	})
	pinnedMachineId: string | null = null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'placementCategory',
		nullable: true,
	})
	placementCategory: MachineCategory | null = null;

	@Property({
		type: 'string[]',
		columnType: 'text[]',
		fieldName: 'placementLocations',
		defaultRaw: `'{}'`,
	})
	placementLocations: string[] = [];

	@Property({
		type: 'boolean',
		fieldName: 'placementWholeMachine',
		default: false,
	})
	placementWholeMachine = false;

	@Property({
		type: 'boolean',
		fieldName: 'placementInterruptible',
		default: false,
	})
	placementInterruptible = false;

	@Property({
		type: 'boolean',
		fieldName: 'placementAllowsContainerIsolation',
		default: false,
	})
	placementAllowsContainerIsolation = false;

	@Property({ ...GEO_COORDINATE_COLUMN, fieldName: 'originLatitude' })
	originLatitude: number | null = null;

	@Property({ ...GEO_COORDINATE_COLUMN, fieldName: 'originLongitude' })
	originLongitude: number | null = null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'placementMinimumTier',
		nullable: true,
	})
	placementMinimumTier: MachineTier | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'placementMinimumGpuMemoryGib',
		nullable: true,
	})
	placementMinimumGpuMemoryGib: number | null = null;

	@Property({
		type: DecimalType,
		columnType: MARKETPLACE_MONEY_COLUMN_TYPE,
		runtimeType: 'string',
		fieldName: 'maxHourlyPriceMicroUsd',
		nullable: true,
	})
	maxHourlyPriceMicroUsd: string | null = null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'startWaitUntil',
		nullable: true,
	})
	startWaitUntil: Date | null = null;

	@Enum({
		items: () => WorkloadMode,
		nativeEnumName: 'workload_mode_enum',
	})
	mode: WorkloadMode;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		defaultRaw: "'[]'::jsonb",
	})
	capabilities: GuestCapability[] = [];

	@Enum({
		items: () => WorkloadState,
		nativeEnumName: 'workload_state_enum',
		default: WorkloadState.UNKNOWN,
	})
	state = WorkloadState.UNKNOWN;

	@Enum({
		items: () => WorkloadDesiredState,
		nativeEnumName: 'workload_desiredstate_enum',
		fieldName: 'desiredState',
		default: WorkloadDesiredState.STARTED,
	})
	desiredState = WorkloadDesiredState.STARTED;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		fieldName: 'stopRequest',
		nullable: true,
	})
	stopRequest: WorkloadStopIntent | null = null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		nullable: true,
	})
	snapshot?: string | null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'sourceImage',
		nullable: true,
	})
	sourceImage: string | null = null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'osUser',
		nullable: true,
	})
	osUser: string | null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'errorReason',
		nullable: true,
	})
	errorReason: string | null;

	@Enum({
		items: () => WorkloadTerminationReason,
		nativeEnumName: 'workload_termination_reason_enum',
		fieldName: 'terminationReason',
		nullable: true,
	})
	terminationReason: WorkloadTerminationReason | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'terminationExitCode',
		nullable: true,
	})
	terminationExitCode: number | null = null;

	@Property({
		type: 'string',
		columnType: `varchar(${WORKLOAD_TERMINATION_SIGNAL_LENGTH})`,
		fieldName: 'terminationSignal',
		nullable: true,
	})
	terminationSignal: string | null = null;

	@Property({
		type: 'string',
		columnType: `varchar(${WORKLOAD_TERMINATION_MESSAGE_LENGTH})`,
		fieldName: 'terminationMessage',
		nullable: true,
	})
	terminationMessage: string | null = null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'terminatedAt',
		nullable: true,
	})
	terminatedAt: Date | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'workloadRestartCount',
		default: 0,
	})
	workloadRestartCount = 0;

	@Property({
		type: 'boolean',
		fieldName: 'restartLimitReached',
		default: false,
	})
	restartLimitReached = false;

	@Formula<Workload>(machineRuntimeSql, { type: 'json', nullable: true })
	machineRuntime: PlacedMachineRuntimeDto | null = null;

	@Formula<Workload>(workloadReadySql, { type: 'boolean' })
	workloadReady = false;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'fundsStoppedAt',
		nullable: true,
	})
	fundsStoppedAt: Date | null = null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'preemptedAt',
		nullable: true,
	})
	preemptedAt: Date | null = null;

	@Property({
		type: 'boolean',
		default: false,
	})
	recoverable = false;

	@Property({
		type: 'boolean',
		fieldName: 'pausedForPayment',
		default: false,
	})
	pausedForPayment = false;

	@Formula<Workload>(paymentHoldLimitSql, { type: 'string', nullable: true })
	paymentHoldLimit: VoucherLimit | null = null;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		defaultRaw: "'{}'::jsonb",
	})
	env: Record<string, string> = {};

	@Property({
		type: 'json',
		columnType: 'jsonb',
		fieldName: 'processSettings',
		nullable: true,
	})
	processSettings: WorkloadSettings | null = null;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		nullable: true,
	})
	entrypoint: string[] | null = null;

	@Property({
		type: 'boolean',
		fieldName: 'networkBlockAll',
		default: false,
	})
	networkBlockAll = false;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'networkAllowList',
		nullable: true,
	})
	networkAllowList: string | null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'domainAllowList',
		nullable: true,
	})
	domainAllowList: string | null;

	@Property({
		type: 'number',
		columnType: 'double precision',
		fieldName: 'egressBandwidthBps',
		nullable: true,
	})
	egressBandwidthBps?: number | null;

	@Property({
		type: 'number',
		columnType: 'double precision',
		fieldName: 'networkThrottleBandwidthBps',
		nullable: true,
	})
	networkThrottleBandwidthBps: number | null = null;

	@Property({
		type: 'number',
		columnType: 'double precision',
		fieldName: 'egressTierBandwidthBps',
		nullable: true,
	})
	egressTierBandwidthBps: number | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'networkThrottleConnectionsPerSecond',
		nullable: true,
	})
	networkThrottleConnectionsPerSecond: number | null = null;

	@Property({
		type: 'boolean',
		fieldName: 'abuseEgressBlock',
		default: false,
	})
	abuseEgressBlock = false;

	@Property({
		type: 'boolean',
		fieldName: 'abuseHold',
		default: false,
	})
	abuseHold = false;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'backupRegistryId',
		nullable: true,
	})
	backupRegistryId: string | null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'backupSnapshot',
		nullable: true,
	})
	backupSnapshot: string | null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'lastBackupAt',
		nullable: true,
	})
	lastBackupAt: Date | null;

	@Property({
		type: BigIntType,
		columnType: 'bigint',
		runtimeType: 'string',
		fieldName: 'backupSizeBytes',
		nullable: true,
	})
	backupSizeBytes: string | null = null;

	@Enum({
		items: () => BackupState,
		nativeEnumName: 'workload_backupstate_enum',
		fieldName: 'backupState',
		default: BackupState.NONE,
	})
	backupState = BackupState.NONE;

	@Property({
		type: 'string',
		columnType: 'text',
		fieldName: 'backupErrorReason',
		nullable: true,
	})
	backupErrorReason: string | null;

	@Enum({
		items: () => JobErrorCode,
		fieldName: 'backupErrorCode',
		nullable: true,
	})
	backupErrorCode: JobErrorCode | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		default: DEFAULT_WORKLOAD_CPU,
	})
	cpu = DEFAULT_WORKLOAD_CPU;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'cpuClass',
		default: CpuClass.DEDICATED,
	})
	cpuClass: CpuClass = CpuClass.DEDICATED;

	@Property({
		type: 'integer',
		columnType: 'integer',
		default: DEFAULT_WORKLOAD_GPU,
	})
	gpu = DEFAULT_WORKLOAD_GPU;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'gpu_type',
		nullable: true,
	})
	gpuType?: GpuType | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		default: DEFAULT_WORKLOAD_MEMORY_GIB,
	})
	mem = DEFAULT_WORKLOAD_MEMORY_GIB;

	@Property({
		type: 'integer',
		columnType: 'integer',
		default: DEFAULT_WORKLOAD_DISK_GIB,
	})
	disk = DEFAULT_WORKLOAD_DISK_GIB;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		fieldName: 'requestedResources',
		nullable: true,
	})
	requestedResources: RequestedResources | null = null;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		defaultRaw: "'[]'::jsonb",
	})
	volumes: WorkloadVolumeDto[] = [];

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'createdAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	createdAt: Date;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'updatedAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
		onUpdate: () => new Date(),
	})
	updatedAt: Date;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'stateChangedAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	stateChangedAt: Date;

	@OneToOne({
		entity: () => WorkloadLastActivity,
		mappedBy: 'workload',
	})
	lastActivityAt?: Rel<WorkloadLastActivity>;

	@Property({
		type: 'boolean',
		default: false,
	})
	pending: boolean | undefined = false;

	@ManyToOne({
		entity: () => BuildInfo,
		inversedBy: 'workloads',
		joinColumn: 'buildInfoSnapshotRef',
		columnType: 'varchar',
		nullable: true,
		deleteRule: 'no action',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_build_info',
	})
	buildInfo?: Rel<BuildInfo> | null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'daemonVersion',
		nullable: true,
	})
	daemonVersion?: string | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'specGeneration',
		default: 0,
	})
	specGeneration = 0;

	@Enum({
		items: () => WorkloadLifecycle,
		nativeEnumName: 'workload_lifecycle_enum',
		fieldName: 'runtimeLifecycle',
		nullable: true,
	})
	runtimeLifecycle: WorkloadLifecycle | null = null;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		fieldName: 'runtimeSpec',
		nullable: true,
		lazy: true,
	})
	runtimeSpec: WorkloadSpec | null = null;

	@Property({
		type: 'string',
		columnType: 'varchar(64)',
		fieldName: 'runtimeSpecDigest',
		nullable: true,
	})
	runtimeSpecDigest: string | null = null;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		fieldName: 'runtimeDirectives',
		nullable: true,
		lazy: true,
	})
	runtimeDirectives: WorkloadDirectives | null = null;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		fieldName: 'runtimeRegistries',
		nullable: true,
	})
	runtimeRegistries: ImageRegistries | null = null;

	@Property({
		type: 'text',
		columnType: 'text',
		fieldName: 'encryptedSecretEnv',
		nullable: true,
		lazy: true,
	})
	encryptedSecretEnv: string | null = null;

	constructor(params?: {
		ownerKind: WorkloadOwnerKind;
		ownerId?: string;
		name?: string;
	}) {
		if (!params) return;

		this.id = randomUUID();
		this.ownerKind = params.ownerKind;
		this.ownerId = params.ownerId ?? this.id;
		this.name = params.name || this.id;
	}

	locateOn(
		location: Pick<Machine, 'country' | 'continent' | 'region'>,
		runtime: PlacedMachineRuntimeDto | null
	): void {
		this.country = location.country;
		this.continent = location.continent;
		this.region = location.region;
		this.machineRuntime = runtime;
	}

	static getBackupStateUpdate(
		backupState: BackupState,
		backupSnapshot?: string | null,
		backupRegistryId?: string | null,
		backupErrorReason?: string | null,
		recoverable?: boolean
	): Partial<Workload> {
		const update: Partial<Workload> = { backupState };

		switch (backupState) {
			case BackupState.NONE:
				update.backupSnapshot = null;
				break;
			case BackupState.COMPLETED: {
				update.lastBackupAt = new Date();
				update.backupErrorReason = null;
				update.backupErrorCode = null;
				break;
			}
		}

		if (backupSnapshot !== undefined) {
			update.backupSnapshot = backupSnapshot;
		}
		if (backupRegistryId !== undefined) {
			update.backupRegistryId = backupRegistryId;
		}
		if (backupErrorReason !== undefined) {
			update.backupErrorReason = backupErrorReason;
		}
		if (recoverable !== undefined) {
			update.recoverable = recoverable;
		}

		return update;
	}

	static getSoftDeleteUpdate(workload: Workload): Partial<Workload> {
		return {
			pending: true,
			desiredState: WorkloadDesiredState.DESTROYED,
			backupState: BackupState.NONE,
			...(workload.holdsRuntime() ? {} : { state: WorkloadState.DESTROYED }),
		};
	}

	holdsRuntime(): boolean {
		return this.machineId !== null && this.runtimeLifecycle !== null;
	}

	isBuiltFromDockerfile(): boolean {
		return !this.snapshot && !this.sourceImage;
	}

	assertValid(): void {
		assertWorkloadDesiredStateAcceptsState(this);
	}

	isErrored(): boolean {
		return ERRORED_WORKLOAD_STATES.has(this.state);
	}

	awaitsAutomaticRestart(): boolean {
		return awaitsAutomaticRestart(this);
	}

	restingState(): WorkloadState | null {
		return RESTING_STATE_BY_DESIRED_STATE[this.desiredState] ?? null;
	}

	isStateSynchronizationTerminal(): boolean {
		if (SYNCHRONIZATION_TERMINAL_STATES.has(this.state)) return true;
		return (
			this.state === WorkloadState.ERROR &&
			!ERROR_RECOVERY_TARGETS.has(this.desiredState)
		);
	}

	enforceInvariants(): Partial<Workload> {
		const changes = getWorkloadInvariantChanges(this);
		Object.assign(this, changes);
		return changes;
	}
}
