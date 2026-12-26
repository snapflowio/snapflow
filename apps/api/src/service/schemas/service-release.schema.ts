/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { gpuTypeSchema } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import * as z from 'zod';
import { workloadPodSchema } from '../../machine/dto/contract/workload-pod.dto';
import { workloadRestartSchema } from '../../machine/dto/contract/workload-spec.dto';
import { cpuClassSchema } from '../../machine/enums/cpu-class.enum';
import { serviceConfigurationSchema } from './service-configuration.schema';

export const serviceReleaseSchema = z.object({
	versionId: z.uuid().nullable(),
	pod: z.object({ spec: workloadPodSchema, restart: workloadRestartSchema }),
	env: z.record(z.string(), z.string()),
	resources: z.object({
		cpu: z.number().positive(),
		cpuClass: cpuClassSchema,
		memoryGiB: z.number().positive(),
		diskGiB: z.number().positive(),
		gpu: z.number().nonnegative(),
		gpuType: gpuTypeSchema.nullable(),
		interruptible: z.boolean(),
	}),
	replicas: z.int().positive(),
	started: z.boolean(),
	registries: z.record(z.string(), z.uuid()),
	dataVersion: z.string().nullable(),
	changesDataFormat: z.boolean(),
	configuration: serviceConfigurationSchema,
	commands: z.object({
		preDeploy: z.string().nullable(),
		postDeploy: z.string().nullable(),
	}),
});

export type ServiceRelease = z.input<typeof serviceReleaseSchema>;
