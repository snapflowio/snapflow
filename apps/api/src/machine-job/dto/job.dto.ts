/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	pageLimit,
	queryInteger,
} from '@snapflow/schemas/common/fields/query.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { MINIMUM_POSITIVE_INTEGER } from '../../common/constants/integer.constants';
import { int32 } from '../../common/dto/fields/number.field';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrUndefined } from '../../common/utils/time.util';
import { CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS } from '../../infra/control-wake/constants/control-wake.constants';
import {
	JOB_ERROR_MESSAGE_MAX_LENGTH,
	JOB_POLL_DEFAULT_LIMIT,
	JOB_POLL_MAX_LIMIT,
	JOB_RESULT_METADATA_MAX_LENGTH,
} from '../constants/job-execution.constants';
import type { Job } from '../entities/job.entity';
import { JobStatus, jobStatusSchema } from '../enums/job-status.enum';
import { JobType, jobTypeSchema } from '../enums/job-type.enum';
import { ResourceType } from '../enums/resource-type.enum';
import { jobExecutionResultSchema } from './job-execution-result.dto';

const JOB_ERROR_MESSAGE_EXAMPLE = 'Failed to create sandbox';
const JSON_TEXT_ERROR = 'Must be a JSON object or array';

function isJsonText(value: string): boolean {
	try {
		const parsed: unknown = JSON.parse(value);
		return typeof parsed === 'object' && parsed !== null;
	} catch {
		return false;
	}
}

export const jobSchema = contract(
	'Job',
	z.object({
		id: z
			.string()
			.meta({ description: 'The ID of the job', example: 'job123' }),
		type: jobTypeSchema.meta({
			description: 'The type of the job',
			example: JobType.CREATE_BACKUP,
		}),
		status: jobStatusSchema.meta({
			description: 'The status of the job',
			example: JobStatus.PENDING,
		}),
		resourceType: z.enum(ResourceType).meta({
			description: 'The type of resource this job operates on',
			example: ResourceType.SANDBOX,
		}),
		resourceId: z.string().meta({
			description:
				'The ID of the resource this job operates on (sandboxId, snapshotRef, etc.)',
			example: 'sandbox123',
		}),
		payload: z.string().optional().meta({
			description:
				'Job-specific JSON-encoded payload data (operational metadata)',
		}),
		traceContext: z
			.record(z.string(), z.string())
			.optional()
			.meta({
				description:
					'OpenTelemetry trace context for distributed tracing (W3C Trace Context format)',
				example: {
					traceparent:
						'00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
				},
			}),
		errorMessage: z.string().optional().meta({
			description: 'Error message if the job failed',
			example: JOB_ERROR_MESSAGE_EXAMPLE,
		}),
		attempt: int32.meta({ description: 'Current one-based execution attempt' }),
		maxAttempts: int32.meta({
			description: 'Maximum permitted execution attempts',
		}),
		leaseToken: z.uuid().optional().meta({
			description: 'Opaque token proving ownership of the current job lease',
		}),
		leaseExpiresAt: z.iso
			.datetime()
			.optional()
			.meta({ description: 'Expiration time of the current job lease' }),
		createdAt: z.iso.datetime().meta({
			description: 'The creation timestamp of the job',
			example: TIMESTAMP_EXAMPLE,
		}),
		updatedAt: z.iso.datetime().optional().meta({
			description: 'The last update timestamp of the job',
			example: TIMESTAMP_EXAMPLE,
		}),
	})
);

export type JobDto = z.input<typeof jobSchema>;

export function toJobDto(
	job: Job,
	payload: string | null = job.payload
): JobDto {
	return {
		id: job.id,
		type: job.type,
		status: job.status,
		resourceType: job.resourceType,
		resourceId: job.resourceId,
		payload: payload || undefined,
		traceContext: job.traceContext ? { ...job.traceContext } : undefined,
		errorMessage: job.errorMessage || undefined,
		attempt: job.attempt,
		maxAttempts: job.maxAttempts,
		leaseToken: job.leaseToken ?? undefined,
		leaseExpiresAt: toIsoStringOrUndefined(job.leaseExpiresAt),
		createdAt: job.createdAt.toISOString(),
		updatedAt: toIsoStringOrUndefined(job.updatedAt),
	};
}

export const pollJobsQuerySchema = z.strictObject({
	timeout: queryInteger()
		.min(MINIMUM_POSITIVE_INTEGER)
		.max(CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS)
		.default(CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS)
		.meta({
			description: `Timeout in seconds for long polling (default and maximum: ${CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS})`,
			example: CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS,
		}),
	limit: pageLimit({
		defaultLimit: JOB_POLL_DEFAULT_LIMIT,
		maximumLimit: JOB_POLL_MAX_LIMIT,
	}).meta({
		description: `Maximum number of jobs to return (default: ${JOB_POLL_DEFAULT_LIMIT}, max: ${JOB_POLL_MAX_LIMIT})`,
		example: JOB_POLL_DEFAULT_LIMIT,
	}),
});

export type PollJobsQueryDto = z.output<typeof pollJobsQuerySchema>;

export const pollJobsResponseSchema = contract(
	'PollJobsResponse',
	z.object({
		jobs: z.array(jobSchema).meta({ description: 'List of jobs' }),
	})
);

export type PollJobsResponseDto = z.input<typeof pollJobsResponseSchema>;

const jobLeaseFields = {
	leaseToken: z.uuid().meta({
		description: 'Opaque lease token returned with the claimed job',
	}),
	attempt: int32.min(MINIMUM_POSITIVE_INTEGER).meta({
		description: 'Execution attempt returned with the claimed job',
	}),
};

export const updateJobStatusSchema = contract(
	'UpdateJobStatus',
	z.strictObject({
		status: jobStatusSchema.meta({
			description: 'The new status of the job',
			example: JobStatus.IN_PROGRESS,
		}),
		...jobLeaseFields,
		errorMessage: z.string().max(JOB_ERROR_MESSAGE_MAX_LENGTH).optional().meta({
			description: 'Error message if the job failed',
			example: JOB_ERROR_MESSAGE_EXAMPLE,
		}),
		resultMetadata: z
			.string()
			.max(JOB_RESULT_METADATA_MAX_LENGTH)
			.refine(isJsonText, { error: JSON_TEXT_ERROR })
			.optional()
			.meta({ description: 'Result metadata for the job' }),
		executionResult: jobExecutionResultSchema,
	})
);

export type UpdateJobStatusDto = z.output<typeof updateJobStatusSchema>;

export const renewJobLeaseSchema = contract(
	'RenewJobLease',
	z.strictObject(jobLeaseFields)
);

export type RenewJobLeaseDto = z.output<typeof renewJobLeaseSchema>;
