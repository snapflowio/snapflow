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
import { WORKLOAD_LIMITS } from '../constants/workload.constants.js';
import { sandboxTerminationReasonSchema } from '../enums/sandbox-termination-reason.enum.js';

export const SANDBOX_TERMINATION_MESSAGE_LENGTH = 1024;
export const SANDBOX_TERMINATION_SIGNAL_LENGTH = 16;

export const sandboxTerminationSchema = contract(
	'SandboxTermination',
	z.strictObject({
		reason: sandboxTerminationReasonSchema,
		exitCode: z.int().min(0).max(WORKLOAD_LIMITS.maximumExitCode).optional(),
		signal: z.string().max(SANDBOX_TERMINATION_SIGNAL_LENGTH).optional(),
		message: z.string().max(SANDBOX_TERMINATION_MESSAGE_LENGTH),
		at: z.iso.datetime(),
		restarts: z.int().min(0),
		restartLimitReached: z.boolean(),
	})
);

export type SandboxTermination = z.output<typeof sandboxTerminationSchema>;
