/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BigIntType, OptionalProps } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Formula,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { DeployTarget } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import type { GpuType } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import { APP_NAME_MAX_LENGTH } from '@snapflow/schemas/service/constants/app-name.constants';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import { ServiceStatus } from '@snapflow/schemas/service/enums/service-status.enum';
import {
	DEFAULT_WORKLOAD_CPU,
	DEFAULT_WORKLOAD_DISK_GIB,
	DEFAULT_WORKLOAD_GPU,
	DEFAULT_WORKLOAD_MEMORY_GIB,
} from '@snapflow/schemas/workload/constants/workload.constants';
import type * as z from 'zod';
import type { PlacementPreferences } from '../../environment/dto/fields/placement-preferences.field';
import { Environment } from '../../environment/entities/environment.entity';
import {
	booleanColumn,
	createdAtColumn,
	integerColumn,
	jsonColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import type {
	ContainerRestartPolicy,
	containerHealthCheckSchema,
	containerUlimitSchema,
} from '../../machine/dto/contract/workload-pod.dto';
import type { PlacedMachineRuntimeDto } from '../../machine/dto/placed-machine-runtime.dto';
import { Machine } from '../../machine/entities/machine.entity';
import { CpuClass } from '../../machine/enums/cpu-class.enum';
import { Organization } from '../../organization/entities/organization.entity';
import { User } from '../../user/entities/user.entity';
import { Volume } from '../../volume/entities/volume.entity';
import { SERVICE_DEFAULT_REPLICAS } from '../constants/service.constants';
import {
	machineRuntimeSql,
	runningMachineSql,
	stateReasonSql,
} from '../queries/service-formula.query';

@Entity({ tableName: 'service' })
@Unique({ name: 'UQ_service_app_name', properties: ['appName'] })
@Unique({ name: 'UQ_service_refresh_token', properties: ['refreshToken'] })
@Unique({
	name: 'UQ_service_environment_name',
	properties: ['environmentId', 'name'],
})
@Index({
	name: 'IDX_service_organization_created',
	properties: ['organizationId', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_service_data_volume',
	properties: ['dataVolumeId'],
	where: '"dataVolumeId" is not null',
})
@Check({
	name: 'CHK_service_kind',
	expression: `"kind" in (${sqlValueList(ServiceKind)})`,
})
@Check({
	name: 'CHK_service_status',
	expression: `"status" in (${sqlValueList(ServiceStatus)})`,
})
@Check({
	name: 'CHK_service_runtime_state',
	expression: `"runtimeState" in (${sqlValueList(ServiceRuntimeState)})`,
})
@Check({
	name: 'CHK_service_deploy_target_override',
	expression: `"deployTargetOverride" is null or "deployTargetOverride" in (${sqlValueList(DeployTarget)})`,
})
@Check({
	name: 'CHK_service_deploy_target_machine',
	expression: `("deployTargetOverride" = '${DeployTarget.MACHINE}' and "machineId" is not null) or ("machineId" is null and ("deployTargetOverride" is null or "deployTargetOverride" <> '${DeployTarget.MACHINE}'))`,
})
@Check({
	name: 'CHK_service_cpu_class',
	expression: `"cpuClass" in (${sqlValueList(CpuClass)})`,
})
@Check({
	name: 'CHK_service_resources',
	expression:
		'"cpu" > 0 and "memoryGiB" > 0 and "diskGiB" > 0 and "gpu" >= 0 and "replicas" > 0',
})
export class Service {
	[OptionalProps]?:
		| 'createdAt'
		| 'updatedAt'
		| 'description'
		| 'icon'
		| 'status'
		| 'runtimeState'
		| 'runtimeStateCheckedAt'
		| 'deployTargetOverride'
		| 'machineId'
		| 'acceptsContainerIsolation'
		| 'placementOverride'
		| 'cpu'
		| 'cpuClass'
		| 'memoryGiB'
		| 'diskGiB'
		| 'gpu'
		| 'gpuType'
		| 'interruptible'
		| 'replicas'
		| 'command'
		| 'preDeployCommand'
		| 'postDeployCommand'
		| 'args'
		| 'encryptedEnv'
		| 'encryptedDeployedConfig'
		| 'deployedVersionId'
		| 'healthCheck'
		| 'restartPolicy'
		| 'stopGracePeriodSeconds'
		| 'shmSizeBytes'
		| 'ulimits'
		| 'dataVolumeId'
		| 'detachFromEnvironmentNetwork'
		| 'autoDeploy'
		| 'createdBy'
		| 'runningMachineId'
		| 'machineRuntime'
		| 'stateReason';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Environment,
		mapToPk: true,
		joinColumn: 'environmentId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_environment',
	})
	environmentId: string;

	@Property(varcharColumn('kind'))
	kind: ServiceKind;

	@Property(textColumn('name'))
	name: string;

	@Property({
		...varcharColumn('appName'),
		columnType: `varchar(${APP_NAME_MAX_LENGTH})`,
	})
	appName: string;

	@Property({ ...textColumn('description'), nullable: true })
	description: string | null = null;

	@Property({ ...textColumn('icon'), nullable: true })
	icon: string | null = null;

	@Property({ ...varcharColumn('status'), default: ServiceStatus.IDLE })
	status: ServiceStatus = ServiceStatus.IDLE;

	@Property({
		...varcharColumn('runtimeState'),
		default: ServiceRuntimeState.STOPPED,
	})
	runtimeState: ServiceRuntimeState = ServiceRuntimeState.STOPPED;

	@Property({
		...timestampColumn('runtimeStateCheckedAt'),
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	runtimeStateCheckedAt: Date;

	@Property({ ...varcharColumn('deployTargetOverride'), nullable: true })
	deployTargetOverride: DeployTarget | null = null;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_machine',
	})
	machineId: string | null = null;

	@Property({ ...booleanColumn('acceptsContainerIsolation'), default: false })
	acceptsContainerIsolation = false;

	@Property({ ...jsonColumn('placementOverride'), nullable: true })
	placementOverride: PlacementPreferences | null = null;

	@Property({ ...integerColumn('cpu'), default: DEFAULT_WORKLOAD_CPU })
	cpu: number = DEFAULT_WORKLOAD_CPU;

	@Property({ ...varcharColumn('cpuClass'), default: CpuClass.SHARED })
	cpuClass: CpuClass = CpuClass.SHARED;

	@Property({
		...integerColumn('memoryGiB'),
		default: DEFAULT_WORKLOAD_MEMORY_GIB,
	})
	memoryGiB: number = DEFAULT_WORKLOAD_MEMORY_GIB;

	@Property({ ...integerColumn('diskGiB'), default: DEFAULT_WORKLOAD_DISK_GIB })
	diskGiB: number = DEFAULT_WORKLOAD_DISK_GIB;

	@Property({ ...integerColumn('gpu'), default: DEFAULT_WORKLOAD_GPU })
	gpu: number = DEFAULT_WORKLOAD_GPU;

	@Property({ ...varcharColumn('gpuType'), nullable: true })
	gpuType: GpuType | null = null;

	@Property({ type: 'boolean', fieldName: 'interruptible', default: false })
	interruptible = false;

	@Property({ ...integerColumn('replicas'), default: SERVICE_DEFAULT_REPLICAS })
	replicas: number = SERVICE_DEFAULT_REPLICAS;

	@Property({ ...textColumn('command'), nullable: true })
	command: string | null = null;

	@Property({ ...textColumn('preDeployCommand'), nullable: true })
	preDeployCommand: string | null = null;

	@Property({ ...textColumn('postDeployCommand'), nullable: true })
	postDeployCommand: string | null = null;

	@Property({
		type: 'string[]',
		columnType: 'text[]',
		fieldName: 'args',
		nullable: true,
	})
	args: string[] | null = null;

	@Property({ ...textColumn('encryptedEnv'), nullable: true })
	encryptedEnv: string | null = null;

	@Property({ ...textColumn('encryptedDeployedConfig'), nullable: true })
	encryptedDeployedConfig: string | null = null;

	@Property(nullableColumn(uuidColumn('deployedVersionId')))
	deployedVersionId: string | null = null;

	@Property({ ...jsonColumn('healthCheck'), nullable: true })
	healthCheck: z.input<typeof containerHealthCheckSchema> | null = null;

	@Property({ ...jsonColumn('restartPolicy'), nullable: true })
	restartPolicy: ContainerRestartPolicy | null = null;

	@Property({ ...integerColumn('stopGracePeriodSeconds'), nullable: true })
	stopGracePeriodSeconds: number | null = null;

	@Property({
		type: new BigIntType('number'),
		columnType: 'bigint',
		fieldName: 'shmSizeBytes',
		nullable: true,
	})
	shmSizeBytes: number | null = null;

	@Property({ ...jsonColumn('ulimits'), nullable: true })
	ulimits: z.input<typeof containerUlimitSchema>[] | null = null;

	@ManyToOne({
		entity: () => Volume,
		mapToPk: true,
		joinColumn: 'dataVolumeId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_data_volume',
	})
	dataVolumeId: string | null = null;

	@Property({
		...booleanColumn('detachFromEnvironmentNetwork'),
		default: false,
	})
	detachFromEnvironmentNetwork = false;

	@Property({ ...booleanColumn('autoDeploy'), default: true })
	autoDeploy = true;

	@Property(varcharColumn('refreshToken'))
	refreshToken: string;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'createdBy',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_created_by',
	})
	createdBy: string | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;

	@Formula<Service>(runningMachineSql, { type: 'string', nullable: true })
	runningMachineId: string | null = null;

	@Formula<Service>(machineRuntimeSql, { type: 'json', nullable: true })
	machineRuntime: PlacedMachineRuntimeDto | null = null;

	@Formula<Service>(stateReasonSql, { type: 'string', nullable: true })
	stateReason: string | null = null;
}
