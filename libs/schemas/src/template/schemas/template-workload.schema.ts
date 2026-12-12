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
import { contract } from '../../common/utils/contract.util.js';
import { WORKLOAD_LIMITS } from '../../sandbox/constants/workload.constants.js';
import { sandboxWorkloadSchema } from '../../sandbox/schemas/sandbox-workload.schema.js';
import {
	TEMPLATE_AUTO_STOP_NEVER,
	TEMPLATE_CONSOLE_INPUT,
	TEMPLATE_LIMITS,
} from '../constants/template.constants.js';
import { TEMPLATE_EXTERNAL_PROBE_KIND } from '../enums/template-external-probe-kind.enum.js';
import {
	boundedPositiveInteger,
	templateExposureNameSchema,
} from './template-fields.schema.js';

export const templateAutoStopSchema = contract(
	'TemplateAutoStop',
	z.union([
		z.literal(TEMPLATE_AUTO_STOP_NEVER),
		z.strictObject({
			idleMinutes: boundedPositiveInteger(TEMPLATE_LIMITS.autoStopIdleMinutes),
		}),
	])
);

export const templateConsoleSchema = contract(
	'TemplateConsole',
	z.strictObject({
		command: z
			.array(z.string().min(1).max(WORKLOAD_LIMITS.commandArgumentLength))
			.min(1)
			.max(WORKLOAD_LIMITS.commandArguments)
			.refine(
				(command) =>
					command.filter((argument) => argument === TEMPLATE_CONSOLE_INPUT)
						.length === 1,
				{
					error: `The console command needs exactly one ${TEMPLATE_CONSOLE_INPUT} argument`,
				}
			),
	})
);

export const templateWorkloadSchema = contract(
	'TemplateWorkload',
	sandboxWorkloadSchema.extend({
		autoStop: templateAutoStopSchema,
		console: templateConsoleSchema.optional(),
	})
);

export const templateExternalProbeSchema = contract(
	'TemplateExternalProbe',
	z.discriminatedUnion('kind', [
		z.strictObject({
			kind: z.literal(TEMPLATE_EXTERNAL_PROBE_KIND.ROUTE_ACTIVE),
		}),
		z.strictObject({
			kind: z.literal(TEMPLATE_EXTERNAL_PROBE_KIND.TCP_CONNECT),
			exposure: templateExposureNameSchema,
		}),
		z.strictObject({
			kind: z.literal(TEMPLATE_EXTERNAL_PROBE_KIND.HTTP),
			exposure: templateExposureNameSchema,
			path: z
				.string()
				.startsWith('/')
				.max(TEMPLATE_LIMITS.externalProbePathLength),
			expectStatus: z
				.int()
				.min(WORKLOAD_LIMITS.minimumExpectedStatus)
				.max(WORKLOAD_LIMITS.maximumExpectedStatus),
		}),
	])
);

export type TemplateWorkload = z.output<typeof templateWorkloadSchema>;
export type TemplateExternalProbe = z.output<
	typeof templateExternalProbeSchema
>;
