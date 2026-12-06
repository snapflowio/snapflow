/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { boundedRecord } from '../../common/dto/fields/record.field';
import {
	JOB_EXECUTION_OUTCOME,
	JOB_EXECUTION_RESULT_SCHEMA_VERSION,
	MACHINE_RELIABILITY_LIMITS,
} from '../../machine/constants/machine-reliability.constants';
import { jobLifecyclePhaseSchema } from '../../machine/enums/job-lifecycle-phase.enum';
import { reliabilityEvidenceValue } from '../../machine/schemas/machine-reliability-evidence.schema';
import { jobErrorCodeSchema } from '../enums/job-error-code.enum';

export const jobExecutionReportFields = {
	phase: jobLifecyclePhaseSchema,
	errorCode: jobErrorCodeSchema,
	retryable: z.boolean(),
	diagnostic: z.string().max(MACHINE_RELIABILITY_LIMITS.DIAGNOSTIC).optional(),
	runtimeIdentity: z.string().max(MACHINE_RELIABILITY_LIMITS.IDENTITY),
	releaseIdentity: z.string().max(MACHINE_RELIABILITY_LIMITS.IDENTITY),
	timingsMs: boundedRecord(z.number().nonnegative(), {
		maxEntries: MACHINE_RELIABILITY_LIMITS.TIMING_FIELDS,
		maxKeyLength: MACHINE_RELIABILITY_LIMITS.EVIDENCE_KEY,
	}).optional(),
	evidence: boundedRecord(
		reliabilityEvidenceValue(
			z.string().max(MACHINE_RELIABILITY_LIMITS.EVIDENCE_VALUE)
		),
		{
			maxEntries: MACHINE_RELIABILITY_LIMITS.EVIDENCE_FIELDS,
			maxKeyLength: MACHINE_RELIABILITY_LIMITS.EVIDENCE_KEY,
		}
	).optional(),
};

export const jobExecutionResultSchema = contract(
	'JobExecutionResultDto',
	z.strictObject({
		schemaVersion: z
			.literal(JOB_EXECUTION_RESULT_SCHEMA_VERSION)
			.meta({ example: JOB_EXECUTION_RESULT_SCHEMA_VERSION }),
		outcome: z.enum(JOB_EXECUTION_OUTCOME),
		...jobExecutionReportFields,
	})
);

export type JobExecutionResultDto = z.output<typeof jobExecutionResultSchema>;
