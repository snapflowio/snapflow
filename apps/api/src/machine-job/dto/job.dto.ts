/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { httpProtocolUrl } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { MINIMUM_POSITIVE_INTEGER } from '../../common/constants/integer.constants';
import { int32 } from '../../common/dto/fields/number.field';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrUndefined } from '../../common/utils/time.util';
import { CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS } from '../../infra/control-wake/constants/control-wake.constants';
import {
	type JobPayload,
	jobPayloadSchema,
} from '../../machine/dto/contract/job-payload.dto';
import { jobResultSchema } from '../../machine/dto/contract/job-result.dto';
import {
	type JobRegistries,
	jobRegistriesSchema,
} from '../../machine/dto/contract/registry.dto';
import {
	type JobTransfers,
	jobTransfersSchema,
} from '../../machine/dto/contract/volume-job-payload.dto';
import { OBJECT_MULTIPART } from '../../object-storage/constants/object-storage.constants';
import {
	JOB_ERROR_MESSAGE_EXAMPLE,
	JOB_ERROR_MESSAGE_MAX_LENGTH,
	JOB_POLL_DEFAULT_LIMIT,
	JOB_POLL_MAX_HELD_JOBS,
	JOB_POLL_MAX_LIMIT,
} from '../constants/job-execution.constants';
import type { Job } from '../entities/job.entity';
import { JobStatus, jobStatusSchema } from '../enums/job-status.enum';
import { JobType, jobTypeSchema } from '../enums/job-type.enum';
import { ResourceType } from '../enums/resource-type.enum';
import { jobExecutionResultSchema } from './job-execution-result.dto';

export const jobSchema = contract(
	'Job',
	z.object({
		id: z
			.string()
			.meta({ description: 'The ID of the job', example: 'job123' }),
		type: jobTypeSchema.meta({
			description: 'The type of the job',
			example: JobType.CREATE_WORKLOAD_BACKUP,
		}),
		status: jobStatusSchema.meta({
			description: 'The status of the job',
			example: JobStatus.PENDING,
		}),
		resourceType: z.enum(ResourceType).meta({
			description: 'The type of resource this job operates on',
			example: ResourceType.WORKLOAD,
		}),
		resourceId: z.string().meta({
			description:
				'The ID of the resource this job operates on (workload ID, snapshot ref, volume ID, etc.)',
			example: '3f2a9c1e-5b7d-4e8f-9a0b-1c2d3e4f5a6b',
		}),
		payload: jobPayloadSchema.optional(),
		redelivered: z.boolean().optional().meta({
			description:
				'Set when a new machine session receives a job an earlier session had started',
		}),
		registries: jobRegistriesSchema.optional().meta({
			description:
				'Set only on a lease renewal: the rotated registry credentials of the running job',
		}),
		transfers: jobTransfersSchema.optional().meta({
			description:
				'Set only on a lease renewal that asked for it: renewed object storage access of the running job',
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
	payload?: JobPayload,
	registries?: JobRegistries,
	transfers?: JobTransfers
): JobDto {
	return {
		id: job.id,
		type: job.type,
		status: job.status,
		resourceType: job.resourceType,
		resourceId: job.resourceId,
		payload,
		registries,
		transfers,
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

export const pollJobsSchema = contract(
	'PollJobs',
	z.strictObject({
		timeout: int32
			.min(MINIMUM_POSITIVE_INTEGER)
			.max(CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS)
			.default(CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS)
			.meta({
				description: 'Timeout in seconds for long polling',
				example: CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS,
			}),
		limit: int32
			.min(MINIMUM_POSITIVE_INTEGER)
			.max(JOB_POLL_MAX_LIMIT)
			.default(JOB_POLL_DEFAULT_LIMIT)
			.meta({
				description: 'Maximum number of jobs to return',
				example: JOB_POLL_DEFAULT_LIMIT,
			}),
		heldJobIds: z.array(z.uuid()).max(JOB_POLL_MAX_HELD_JOBS).meta({
			description:
				'Every job the machine is running or still has a result to report for. A leased job that is missing from this list is delivered again.',
		}),
	})
);

export type PollJobsDto = z.output<typeof pollJobsSchema>;

export const pollJobsResponseSchema = contract(
	'PollJobsResponse',
	z.object({
		jobs: z.array(jobSchema).meta({ description: 'List of jobs' }),
		revokedJobIds: z.array(z.uuid()).meta({
			description:
				'Held jobs the control plane cancelled. Stop them and leave them out of heldJobIds once they have stopped.',
		}),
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
		resultMetadata: jobResultSchema.optional(),
		executionResult: jobExecutionResultSchema,
	})
);

export type UpdateJobStatusDto = z.output<typeof updateJobStatusSchema>;

export const renewJobLeaseSchema = contract(
	'RenewJobLease',
	z.strictObject({
		...jobLeaseFields,
		refreshTransfers: z.boolean().optional().meta({
			description:
				'Ask for renewed object storage access for the transfers of the job',
		}),
	})
);

export type RenewJobLeaseDto = z.output<typeof renewJobLeaseSchema>;

export const createJobUploadPartSchema = contract(
	'CreateJobUploadPart',
	z.strictObject({
		...jobLeaseFields,
		partNumber: int32
			.min(MINIMUM_POSITIVE_INTEGER)
			.max(OBJECT_MULTIPART.MAXIMUM_PARTS)
			.meta({ description: 'One-based number of the object part' }),
	})
);

export type CreateJobUploadPartDto = z.output<typeof createJobUploadPartSchema>;

export const jobUploadPartSchema = contract(
	'JobUploadPart',
	z.object({
		url: httpProtocolUrl.meta({
			description: 'Short-lived presigned URL that accepts the part with PUT',
		}),
	})
);

export type JobUploadPartDto = z.input<typeof jobUploadPartSchema>;
