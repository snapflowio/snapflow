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
import { workloadTerminationSchema } from '@snapflow/schemas/workload/schemas/workload-termination.schema';
import * as z from 'zod';
import {
	nonnegativeInteger,
	positiveInteger,
} from '../../../common/dto/fields/number.field';
import { jobExecutionReportFields } from '../../../machine-job/dto/job-execution-result.dto';
import { WORKLOAD_POD_LIMITS } from '../../../workload/constants/workload-pod.constants';
import { containerHealthSchema } from '../../../workload/enums/container-health.enum';
import { containerStateSchema } from '../../../workload/enums/container-state.enum';
import { workloadObservedStatusVerdictSchema } from '../../../workload/enums/workload-observed-status-verdict.enum';
import { workloadRuntimeStateSchema } from '../../../workload/enums/workload-runtime-state.enum';
import { MACHINE_OBSERVED_STATUS_LIMITS } from '../../constants/machine-desired-state.constants';
import { uint64 } from '../fields/machine-contract.field';

export const workloadContainerStatusSchema = contract(
	'WorkloadContainerStatus',
	z.strictObject({
		name: z.string().nonempty(),
		state: containerStateSchema,
		restarts: nonnegativeInteger,
		restartAttempts: nonnegativeInteger.meta({
			description:
				'Restarts since the container last ran without an exit for ten minutes; a run of that length sets it back to 0',
		}),
		termination: workloadTerminationSchema.optional(),
		readyAt: offsetDateTime.optional(),
		health: containerHealthSchema.optional(),
		healthFailure: z
			.string()
			.max(MACHINE_OBSERVED_STATUS_LIMITS.maximumHealthFailureLength)
			.optional()
			.meta({
				description: 'Error and output of the last failed health check',
			}),
	})
);

export type WorkloadContainerStatus = z.output<
	typeof workloadContainerStatusSchema
>;

export const convergenceResultSchema = contract(
	'ConvergenceResult',
	z.strictObject(jobExecutionReportFields)
);

export type ConvergenceResult = z.output<typeof convergenceResultSchema>;

export const workloadObservedStatusSchema = contract(
	'WorkloadObservedStatus',
	z.strictObject({
		workloadId: z.uuid(),
		assignmentGeneration: positiveInteger,
		observedSpecGeneration: nonnegativeInteger,
		state: workloadRuntimeStateSchema,
		errorReason: z.string().optional(),
		recoverable: z.boolean(),
		observedAt: offsetDateTime,
		daemonVersion: z
			.string()
			.max(MACHINE_OBSERVED_STATUS_LIMITS.maximumDaemonVersionLength)
			.optional(),
		result: convergenceResultSchema.optional(),
		paymentHeld: z.boolean(),
		termination: workloadTerminationSchema.optional(),
		workloadReadyAt: offsetDateTime.optional().meta({
			description:
				'When the workload last passed its readiness check; absent while it is not ready',
		}),
		restarting: z.boolean(),
		forkDiskGib: nonnegativeInteger,
		containers: z
			.array(workloadContainerStatusSchema)
			.max(WORKLOAD_POD_LIMITS.maximumContainers),
	})
);

export type WorkloadObservedStatus = z.output<
	typeof workloadObservedStatusSchema
>;

export const workloadObservedStatusReportSchema = contract(
	'WorkloadObservedStatusReport',
	z.strictObject({
		desiredStateRevision: uint64,
		statuses: z
			.array(workloadObservedStatusSchema)
			.max(MACHINE_OBSERVED_STATUS_LIMITS.maximumStatusesPerReport),
	})
);

export type WorkloadObservedStatusReport = z.output<
	typeof workloadObservedStatusReportSchema
>;

export const workloadObservedStatusAcknowledgementSchema = contract(
	'WorkloadObservedStatusAcknowledgement',
	z.object({
		workloadId: z.uuid(),
		verdict: workloadObservedStatusVerdictSchema,
		reason: z.string().optional(),
	})
);

export type WorkloadObservedStatusAcknowledgement = z.input<
	typeof workloadObservedStatusAcknowledgementSchema
>;

export const workloadObservedStatusReportResultSchema = contract(
	'WorkloadObservedStatusReportResult',
	z.object({
		acknowledgements: z.array(workloadObservedStatusAcknowledgementSchema),
	})
);

export type WorkloadObservedStatusReportResult = z.input<
	typeof workloadObservedStatusReportResultSchema
>;
