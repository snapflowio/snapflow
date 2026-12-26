/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { deployTargetSchema } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import { serviceIcon } from '@snapflow/schemas/service/fields/service-icon.field';
import { MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS } from '@snapflow/schemas/workload/constants/workload.constants';
import * as z from 'zod';
import {
	nonnegativeInt32,
	positiveInt32,
	positiveInteger,
} from '../../common/dto/fields/number.field';
import { placementPreferencesInputSchema } from '../../environment/dto/fields/placement-preferences.field';
import {
	containerHealthCheckSchema,
	containerRestartPolicySchema,
	containerUlimitSchema,
} from '../../machine/dto/contract/workload-pod.dto';
import { cpuClassSchema } from '../../machine/enums/cpu-class.enum';
import type { Service } from '../entities/service.entity';

export const serviceName = z
	.string()
	.trim()
	.nonempty()
	.meta({ example: 'web' });

export const createServiceShape = {
	environmentId: z.uuid(),
	name: serviceName,
	appName: z.string().trim().nonempty().optional().meta({
		description:
			'Base of the generated app name; defaults to the name. A random suffix is added.',
	}),
	description: z.string().nullable().optional(),
};

export const updateServiceShape = {
	name: serviceName.optional(),
	description: z.string().nullable().optional(),
	icon: serviceIcon.nullable().optional(),
	cpu: positiveInt32.optional(),
	cpuClass: cpuClassSchema.optional(),
	memoryGiB: positiveInt32.optional(),
	diskGiB: positiveInt32.optional(),
	args: z.array(z.string()).nullable().optional(),
	healthCheck: containerHealthCheckSchema.nullable().optional(),
	restartPolicy: containerRestartPolicySchema.nullable().optional(),
	stopGracePeriodSeconds: nonnegativeInt32
		.max(MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS)
		.nullable()
		.optional(),
	shmSizeBytes: positiveInteger.nullable().optional(),
	ulimits: z.array(containerUlimitSchema).nullable().optional(),
	deployTargetOverride: deployTargetSchema.nullable().optional(),
	machineId: z.uuid().nullable().optional(),
	placementOverride: placementPreferencesInputSchema.nullable().optional(),
	detachFromEnvironmentNetwork: z.boolean().optional().meta({
		description:
			'Take the service off the environment network; applies to the running service without a deploy',
	}),
};

const serviceSettingsSchema = z.object(updateServiceShape);

export type ServiceSettingsDto = z.output<typeof serviceSettingsSchema>;

export const serviceRuntimeSettingsShape = {
	args: z.array(z.string()).nullable(),
	stopGracePeriodSeconds: z.int().nullable(),
	shmSizeBytes: z.int().nullable(),
	healthCheck: containerHealthCheckSchema.nullable(),
	restartPolicy: containerRestartPolicySchema.nullable(),
	ulimits: z.array(containerUlimitSchema).nullable(),
	dataVolumeId: z.string().nullable(),
};

const serviceRuntimeSettingsSchema = z.object(serviceRuntimeSettingsShape);

export function toServiceRuntimeSettings(
	service: Service
): z.input<typeof serviceRuntimeSettingsSchema> {
	return {
		args: service.args,
		stopGracePeriodSeconds: service.stopGracePeriodSeconds,
		shmSizeBytes: service.shmSizeBytes,
		healthCheck: service.healthCheck,
		restartPolicy: service.restartPolicy,
		ulimits: service.ulimits,
		dataVolumeId: service.dataVolumeId,
	};
}
