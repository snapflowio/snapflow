/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';
import { contract } from '../../common/utils/contract.util';
import { NETWORKING_INPUT_LIMITS } from '../../networking/constants/networking.constants';
import {
	MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS,
	WORKLOAD_LIMITS,
	WORKLOAD_STOP_SIGNALS,
} from '../constants/workload.constants';

const MINIMUM_POSITIVE_SECONDS = 1;

const workloadPort = z
	.int()
	.min(NETWORKING_INPUT_LIMITS.minimumPort)
	.max(NETWORKING_INPUT_LIMITS.maximumPort);

const positiveSeconds = (maximum: number) =>
	z.int().min(MINIMUM_POSITIVE_SECONDS).max(maximum);

export const workloadStopSignalSchema = contract(
	'WorkloadStopSignal',
	z.enum(WORKLOAD_STOP_SIGNALS)
);

export const workloadExecActionSchema = contract(
	'WorkloadExecAction',
	z.strictObject({
		kind: z.literal('exec'),
		command: z
			.array(z.string().min(1).max(WORKLOAD_LIMITS.commandArgumentLength))
			.min(1)
			.max(WORKLOAD_LIMITS.commandArguments),
	})
);

export const workloadHttpActionSchema = contract(
	'WorkloadHttpAction',
	z.strictObject({
		kind: z.literal('http'),
		port: workloadPort,
		path: z.string().startsWith('/').max(WORKLOAD_LIMITS.probePathLength),
		expectStatus: z
			.int()
			.min(WORKLOAD_LIMITS.minimumExpectedStatus)
			.max(WORKLOAD_LIMITS.maximumExpectedStatus)
			.optional()
			.meta({
				description:
					'Status the check expects. Without it, any answer below 500 passes, and so does a port that answers but does not speak HTTP',
			}),
	})
);

export const workloadTcpProbeSchema = contract(
	'WorkloadTcpProbe',
	z.strictObject({ kind: z.literal('tcp'), port: workloadPort })
);

export const workloadLogProbeSchema = contract(
	'WorkloadLogProbe',
	z.strictObject({
		kind: z.literal('log'),
		pattern: z.string().min(1).max(WORKLOAD_LIMITS.logPatternLength),
	})
);

export const workloadHookSchema = contract(
	'WorkloadHook',
	z.strictObject({
		action: z.discriminatedUnion('kind', [
			workloadExecActionSchema,
			workloadHttpActionSchema,
		]),
		timeoutSeconds: positiveSeconds(WORKLOAD_LIMITS.hookTimeoutSeconds),
	})
);

export const workloadSaveSchema = contract(
	'WorkloadSave',
	z.strictObject({
		prepare: z
			.array(workloadExecActionSchema)
			.min(1)
			.max(WORKLOAD_LIMITS.saveSteps),
		resume: z.array(workloadExecActionSchema).max(WORKLOAD_LIMITS.saveSteps),
		timeoutSeconds: positiveSeconds(WORKLOAD_LIMITS.saveTimeoutSeconds),
	})
);

export const workloadReadinessSchema = contract(
	'WorkloadReadiness',
	z.strictObject({
		probe: z.discriminatedUnion('kind', [
			workloadExecActionSchema,
			workloadHttpActionSchema,
			workloadTcpProbeSchema,
			workloadLogProbeSchema,
		]),
		startGraceSeconds: positiveSeconds(WORKLOAD_LIMITS.startGraceSeconds),
		intervalSeconds: positiveSeconds(WORKLOAD_LIMITS.probeIntervalSeconds),
	})
);

export const workloadRestartPolicySchema = contract(
	'WorkloadRestartPolicy',
	z.discriminatedUnion('kind', [
		z.strictObject({ kind: z.literal('never') }),
		z.strictObject({
			kind: z.literal('on-failure'),
			exitCodes: z
				.array(z.int().min(1).max(WORKLOAD_LIMITS.maximumExitCode))
				.min(1)
				.max(WORKLOAD_LIMITS.restartExitCodes)
				.optional(),
		}),
		z.strictObject({ kind: z.literal('always') }),
	])
);

export const workloadSettingsSchema = contract(
	'WorkloadSettings',
	z.strictObject({
		stopSignal: workloadStopSignalSchema.optional(),
		stopGracePeriodSeconds: z
			.int()
			.min(0)
			.max(MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS)
			.optional(),
		restartPolicy: workloadRestartPolicySchema.optional(),
		postStart: workloadHookSchema.optional(),
		preStop: workloadHookSchema.optional(),
		save: workloadSaveSchema.optional(),
		readiness: workloadReadinessSchema.optional(),
	})
);

export type WorkloadSettings = z.output<typeof workloadSettingsSchema>;
export type WorkloadRestartPolicy = z.output<
	typeof workloadRestartPolicySchema
>;
export type WorkloadExecAction = z.output<typeof workloadExecActionSchema>;
