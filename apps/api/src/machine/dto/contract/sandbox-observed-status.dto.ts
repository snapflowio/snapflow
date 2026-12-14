/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { sandboxTerminationSchema } from '@snapflow/schemas/sandbox/schemas/sandbox-termination.schema';
import * as z from 'zod';
import {
	nonnegativeInteger,
	positiveInteger,
} from '../../../common/dto/fields/number.field';
import { jobExecutionReportFields } from '../../../machine-job/dto/job-execution-result.dto';
import { sandboxObservedStatusVerdictSchema } from '../../../sandbox/enums/sandbox-observed-status-verdict.enum';
import { sandboxRuntimeStateSchema } from '../../../sandbox/enums/sandbox-runtime-state.enum';
import { MACHINE_OBSERVED_STATUS_LIMITS } from '../../constants/machine-desired-state.constants';
import { uint64 } from '../fields/machine-contract.field';

export const convergenceResultSchema = contract(
	'ConvergenceResult',
	z.strictObject(jobExecutionReportFields)
);

export type ConvergenceResult = z.output<typeof convergenceResultSchema>;

export const sandboxObservedStatusSchema = contract(
	'SandboxObservedStatus',
	z.strictObject({
		sandboxId: z.uuid(),
		assignmentGeneration: positiveInteger,
		observedSpecGeneration: nonnegativeInteger,
		state: sandboxRuntimeStateSchema,
		errorReason: z.string().optional(),
		recoverable: z.boolean(),
		observedAt: offsetDateTime,
		daemonVersion: z
			.string()
			.max(MACHINE_OBSERVED_STATUS_LIMITS.maximumDaemonVersionLength)
			.optional(),
		result: convergenceResultSchema.optional(),
		paymentHeld: z.boolean(),
		termination: sandboxTerminationSchema.optional(),
		workloadReadyAt: offsetDateTime.optional().meta({
			description:
				'When the workload last passed its readiness check; absent while it is not ready',
		}),
		restarting: z.boolean(),
		forkDiskGib: nonnegativeInteger,
	})
);

export type SandboxObservedStatus = z.output<
	typeof sandboxObservedStatusSchema
>;

export const sandboxObservedStatusReportSchema = contract(
	'SandboxObservedStatusReport',
	z.strictObject({
		desiredStateRevision: uint64,
		statuses: z
			.array(sandboxObservedStatusSchema)
			.max(MACHINE_OBSERVED_STATUS_LIMITS.maximumStatusesPerReport),
	})
);

export type SandboxObservedStatusReport = z.output<
	typeof sandboxObservedStatusReportSchema
>;

export const sandboxObservedStatusAcknowledgementSchema = contract(
	'SandboxObservedStatusAcknowledgement',
	z.object({
		sandboxId: z.uuid(),
		verdict: sandboxObservedStatusVerdictSchema,
		reason: z.string().optional(),
	})
);

export type SandboxObservedStatusAcknowledgement = z.input<
	typeof sandboxObservedStatusAcknowledgementSchema
>;

export const sandboxObservedStatusReportResultSchema = contract(
	'SandboxObservedStatusReportResult',
	z.object({
		acknowledgements: z.array(sandboxObservedStatusAcknowledgementSchema),
	})
);

export type SandboxObservedStatusReportResult = z.input<
	typeof sandboxObservedStatusReportResultSchema
>;
