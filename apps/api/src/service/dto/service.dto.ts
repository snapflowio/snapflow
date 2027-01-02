/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { queryBoolean } from '@snapflow/schemas/common/fields/query.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { deployTargetSchema } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import { gpuTypeSchema } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import { serviceKindSchema } from '@snapflow/schemas/service/enums/service-kind.enum';
import { serviceRuntimeStateSchema } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import { serviceStatusSchema } from '@snapflow/schemas/service/enums/service-status.enum';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import { placementPreferencesSchema } from '../../environment/dto/fields/placement-preferences.field';
import { placedMachineRuntimeSchema } from '../../machine/dto/placed-machine-runtime.dto';
import { cpuClassSchema } from '../../machine/enums/cpu-class.enum';
import type { Service } from '../entities/service.entity';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

export const serviceResourcesSchema = contract(
	'ServiceResources',
	z.object({
		cpu: z.int().meta({ description: 'vCPUs of each replica' }),
		cpuClass: cpuClassSchema,
		memoryGiB: z.int().meta({ description: 'Memory of each replica in GiB' }),
		diskGiB: z.int().meta({ description: 'Disk of each replica in GiB' }),
		gpu: z.int().meta({ description: 'GPUs of each replica' }),
		gpuType: gpuTypeSchema.nullable(),
		interruptible: z.boolean().meta({
			description:
				'Whether each replica runs at the interruptible price, so that it may be stopped',
		}),
	})
);

export const serviceSchema = contract(
	'Service',
	z.object({
		id: z.string().meta({ description: 'Service ID' }),
		organizationId: z.string(),
		environmentId: z.string(),
		kind: serviceKindSchema,
		name: z.string().meta({ example: 'web' }),
		appName: z.string().meta({
			description:
				'DNS name of the service on the environment network, also used for generated hosts and volume names',
			example: 'web-x8k2pq',
		}),
		description: z.string().nullable(),
		icon: z.string().nullable(),
		status: serviceStatusSchema,
		runtimeState: serviceRuntimeStateSchema,
		stateReason: z.string().nullable().meta({
			description:
				'Why the service stopped or failed; null when there is nothing to report',
		}),
		deployTargetOverride: deployTargetSchema.nullable().meta({
			description:
				"Deploy target of this service; null uses the environment's target",
		}),
		machineId: z.string().nullable().meta({
			description:
				'Machine chosen for this service; null when the environment or the marketplace decides',
		}),
		runningMachineId: z.string().nullable().meta({
			description:
				'Machine the service runs on now; null when it has no replica on a machine',
		}),
		machineRuntime: placedMachineRuntimeSchema.nullable().meta({
			description:
				'How the machine the service runs on isolates it and what it supports; null while the service is on no machine or the machine has not reported it',
		}),
		placementOverride: placementPreferencesSchema.nullable(),
		resources: serviceResourcesSchema,
		replicas: z.int(),
		detachFromEnvironmentNetwork: z.boolean().meta({
			description:
				'Whether the service is off the environment network: other services cannot reach it and it cannot reach them',
		}),
		autoDeploy: z.boolean(),
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type ServiceDto = z.input<typeof serviceSchema>;

export function toServiceDto(service: Service): ServiceDto {
	return {
		id: service.id,
		organizationId: service.organizationId,
		environmentId: service.environmentId,
		kind: service.kind,
		name: service.name,
		appName: service.appName,
		description: service.description,
		icon: service.icon,
		status: service.status,
		runtimeState: service.runtimeState,
		deployTargetOverride: service.deployTargetOverride,
		machineId: service.machineId,
		runningMachineId: service.runningMachineId,
		machineRuntime: service.machineRuntime,
		stateReason: service.stateReason,
		placementOverride: service.placementOverride,
		resources: {
			cpu: service.cpu,
			cpuClass: service.cpuClass,
			memoryGiB: service.memoryGiB,
			diskGiB: service.diskGiB,
			gpu: service.gpu,
			gpuType: service.gpuType,
			interruptible: service.interruptible,
		},
		replicas: service.replicas,
		detachFromEnvironmentNetwork: service.detachFromEnvironmentNetwork,
		autoDeploy: service.autoDeploy,
		createdAt: service.createdAt.toISOString(),
		updatedAt: service.updatedAt.toISOString(),
	};
}

export const moveServiceSchema = contract(
	'MoveService',
	z.strictObject({
		environmentId: z.uuid().meta({
			description: 'Environment to move the service to, in any project',
		}),
	})
);

export type MoveServiceDto = z.output<typeof moveServiceSchema>;

export const deleteServiceQuerySchema = z.strictObject({
	deleteVolumes: queryBoolean().meta({
		description:
			'Also delete the data volume; by default it stays as a detached volume',
	}),
	deleteBackupFiles: queryBoolean().meta({
		description:
			'Also delete the files its backups wrote to destinations; by default they stay and can still be restored',
	}),
});

export type DeleteServiceQueryDto = z.output<typeof deleteServiceQuerySchema>;
