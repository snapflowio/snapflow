/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Body,
	Controller,
	HttpStatus,
	Logger,
	Param,
	ParseUUIDPipe,
	Post,
	Res,
	ServiceUnavailableException,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { errorMessage, errorStack } from '../../common/utils/error/error.util';
import { ActiveMachineSession } from '../../machine/decorators/machine-session.decorator';
import type { MachineSession } from '../../machine/entities/machine-session.entity';
import { MachineSessionGuard } from '../../machine/guards/machine-session.guard';
import {
	JOB_CONTROLLER_PATH,
	JOB_STATUS_ROUTE,
} from '../constants/job-execution.constants';
import {
	type CreateJobUploadPartDto,
	createJobUploadPartSchema,
	type JobDto,
	type JobUploadPartDto,
	jobSchema,
	jobUploadPartSchema,
	type PollJobsDto,
	type PollJobsResponseDto,
	pollJobsResponseSchema,
	pollJobsSchema,
	type RenewJobLeaseDto,
	renewJobLeaseSchema,
	toJobDto,
	type UpdateJobStatusDto,
	updateJobStatusSchema,
} from '../dto/job.dto';
import { JobCompletionService } from '../services/job-completion.service';
import { JobLeaseService } from '../services/job-lease.service';
import { JobObjectService } from '../services/job-object.service';
import { JobPollService } from '../services/job-poll.service';

const JOB_POLL_SHUTDOWN_RETRY_SECONDS = 5;

@Controller(JOB_CONTROLLER_PATH)
@ApiTags(OpenApiTag.MACHINE_JOBS)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class JobController {
	private readonly logger = new Logger(JobController.name);

	constructor(
		private readonly jobPolls: JobPollService,
		private readonly jobCompletions: JobCompletionService,
		private readonly jobLeases: JobLeaseService,
		private readonly jobObjects: JobObjectService
	) {}

	@Post('poll')
	@ApiOperation({
		summary: 'Long poll for jobs',
		operationId: 'pollJobs',
		description:
			'Long poll endpoint for machines to fetch jobs. Returns leased jobs the machine does not hold first, then pending jobs, and the held jobs that were cancelled. Returns immediately if jobs or cancellations are available, otherwise waits up to timeout seconds.',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'List of jobs for the machine',
		schema: pollJobsResponseSchema,
	})
	async pollJobs(
		@Res({ passthrough: true }) response: Response,
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() machineSession: MachineSession,
		@Body({ schema: pollJobsSchema })
		{ heldJobIds, limit, timeout }: PollJobsDto
	): Promise<PollJobsResponseDto> {
		this.logger.debug(
			`Machine ${machineContext.machineId} polling for jobs (timeout: ${timeout}s, limit: ${limit}, held: ${heldJobIds.length})`
		);

		const signal = scopedAbortSignal();
		try {
			const { jobs, revokedJobIds } = await this.jobPolls.pollJobs(
				{
					machineId: machineContext.machineId,
					machineSessionId: machineSession.id,
					heldJobIds,
					limit,
				},
				timeout,
				signal
			);
			this.logger.debug(
				`Returning ${jobs.length} jobs and ${revokedJobIds.length} revocations to machine ${machineContext.machineId}`
			);
			return { jobs, revokedJobIds };
		} catch (error: unknown) {
			if (signal?.aborted) {
				this.logger.debug(
					`Polling aborted for disconnected machine ${machineContext.machineId}`
				);
				return { jobs: [], revokedJobIds: [] };
			}
			if (error instanceof ServiceUnavailableException) {
				response.setHeader('Connection', 'close');
				response.setHeader('Retry-After', JOB_POLL_SHUTDOWN_RETRY_SECONDS);
			}
			this.logger.error(
				`Error polling jobs for machine ${machineContext.machineId}: ${errorMessage(error)}`,
				errorStack(error)
			);
			throw error;
		}
	}

	@Post(JOB_STATUS_ROUTE)
	@ApiOperation({
		summary: 'Update job status',
		operationId: 'updateJobStatus',
	})
	@ApiParam({
		name: 'jobId',
		description: 'ID of the job',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Job status updated successfully',
		schema: jobSchema,
	})
	async updateJobStatus(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() machineSession: MachineSession,
		@Param('jobId', ParseUUIDPipe) jobId: string,
		@Body({ schema: updateJobStatusSchema })
		updateJobStatusDto: UpdateJobStatusDto
	): Promise<JobDto> {
		this.logger.debug(
			`Machine ${machineContext.machineId} updating job ${jobId} status to ${updateJobStatusDto.status}`
		);

		const job = await this.jobCompletions.complete({
			machineId: machineContext.machineId,
			machineSessionId: machineSession.id,
			jobId,
			status: updateJobStatusDto.status,
			leaseToken: updateJobStatusDto.leaseToken,
			attempt: updateJobStatusDto.attempt,
			errorMessage: updateJobStatusDto.errorMessage,
			resultMetadata: updateJobStatusDto.resultMetadata,
			executionResult: updateJobStatusDto.executionResult,
		});

		return toJobDto(job);
	}

	@Post(':jobId/lease')
	@ApiOperation({
		summary: 'Renew an active job lease',
		operationId: 'renewJobLease',
	})
	@ApiParam({
		name: 'jobId',
		description: 'ID of the job',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Job lease renewed successfully',
		schema: jobSchema,
	})
	async renewJobLease(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() machineSession: MachineSession,
		@Param('jobId', ParseUUIDPipe) jobId: string,
		@Body({ schema: renewJobLeaseSchema }) renewJobLeaseDto: RenewJobLeaseDto
	): Promise<JobDto> {
		return this.jobLeases.renewLease(
			machineContext.machineId,
			machineSession.id,
			jobId,
			renewJobLeaseDto.leaseToken,
			renewJobLeaseDto.attempt,
			renewJobLeaseDto.refreshTransfers ?? false
		);
	}

	@Post(':jobId/upload-parts')
	@ApiOperation({
		summary: 'Create an upload URL for one part of the job object',
		operationId: 'createJobUploadPart',
	})
	@ApiParam({
		name: 'jobId',
		description: 'ID of the job',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		description: 'Upload URL created successfully',
		schema: jobUploadPartSchema,
	})
	async createJobUploadPart(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@Param('jobId', ParseUUIDPipe) jobId: string,
		@Body({ schema: createJobUploadPartSchema })
		createJobUploadPartDto: CreateJobUploadPartDto
	): Promise<JobUploadPartDto> {
		return {
			url: await this.jobObjects.partUrl({
				machineId: machineContext.machineId,
				jobId,
				...createJobUploadPartDto,
			}),
		};
	}
}
