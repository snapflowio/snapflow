/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import type { JobObjectResult } from '../../machine/dto/contract/job-result.dto';
import type { MultipartUpload } from '../../object-storage/types/object-multipart.types';
import { isRejectedByObjectStorage } from '../../object-storage/utils/object-storage-error.util';
import { Job } from '../entities/job.entity';
import { JobStatus } from '../enums/job-status.enum';
import { MachineJobApiErrorCode } from '../enums/machine-job-api-error-code.enum';
import type { StoredJobUpload } from '../types/stored-job-payload.types';
import { assertActiveLease } from '../utils/active-job-lease.util';
import { jobNotFound } from '../utils/job-error.util';
import { projectionRetryExhausted } from '../utils/job-projection-retry.util';
import { JobObjectStoreService } from './job-object-store.service';

interface JobPartRequest {
	machineId: string;
	jobId: string;
	leaseToken: string;
	attempt: number;
	partNumber: number;
}

@Injectable()
export class JobObjectService {
	private readonly logger = new Logger(JobObjectService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly objects: JobObjectStoreService
	) {}

	async partUrl(request: JobPartRequest): Promise<string> {
		const manager = this.entityManager.fork();
		const job = await manager.findOne(Job, { id: request.jobId });
		if (!job) throw new NotFoundException(jobNotFound(request.jobId));
		assertActiveLease(
			job,
			request.machineId,
			request.leaseToken,
			request.attempt,
			await databaseNow(manager)
		);
		const upload = jobUpload(job);
		if (!upload || request.partNumber > maximumParts(upload)) {
			throw new BadRequestException(
				apiError(
					MachineJobApiErrorCode.UPLOAD_PART_INVALID,
					'The job has no upload with this part number. Stay within the part and object sizes of the job payload.'
				)
			);
		}
		return this.objects.partUrl(upload, request.partNumber);
	}

	async settle(job: Job): Promise<void> {
		const upload = jobUpload(job);
		if (!upload) return;
		if (job.status !== JobStatus.COMPLETED) {
			await this.discard(job, upload);
			return;
		}
		const rejection = await this.publish(job, upload);
		if (rejection === null) return;
		this.logger.warn(
			`Rejected the object of ${job.type} job ${job.id}: ${rejection}`
		);
		await this.discard(job, upload);
		job.status = JobStatus.FAILED;
		job.errorMessage = rejection;
		await this.entityManager.flush();
	}

	private async publish(
		job: Job,
		upload: StoredJobUpload
	): Promise<string | null> {
		const receipt = jobReceipt(job);
		if (!receipt) return 'The machine reported no uploaded object';
		if (!isCompletePartList(upload, receipt)) {
			return 'The machine reported an incomplete upload';
		}
		try {
			const stored = await this.objects.complete(upload, receipt.parts);
			if (stored === receipt.sizeBytes) return null;
			await this.objects.remove(upload);
		} catch (error) {
			if (!isFinal(job, error)) throw error;
			return `Object storage rejected the upload: ${errorMessage(error)}`;
		}
		return 'The stored object does not have the size the machine reported';
	}

	private async discard(job: Job, upload: StoredJobUpload): Promise<void> {
		try {
			await this.objects.abort(upload);
		} catch (error) {
			if (!isFinal(job, error)) throw error;
			this.logger.warn(
				`Could not abort the upload of ${job.type} job ${job.id}: ${errorMessage(error)}`
			);
		}
	}
}

function isFinal(job: Job, error: unknown): boolean {
	return (
		isRejectedByObjectStorage(error) ||
		projectionRetryExhausted(job.completedAt, new Date())
	);
}

function jobUpload(job: Job): StoredJobUpload | undefined {
	return (job.payload?.execToObject ?? job.payload?.archiveToObject)?.upload;
}

function jobReceipt(job: Job): JobObjectResult | undefined {
	return (
		job.resultMetadata?.execToObject ?? job.resultMetadata?.archiveToObject
	);
}

function maximumParts(upload: MultipartUpload): number {
	return Math.ceil(upload.maximumSizeBytes / upload.partSizeBytes);
}

function isCompletePartList(
	upload: MultipartUpload,
	{ parts, sizeBytes }: JobObjectResult
): boolean {
	return (
		sizeBytes <= upload.maximumSizeBytes &&
		parts.length === Math.max(1, Math.ceil(sizeBytes / upload.partSizeBytes)) &&
		parts.every(({ partNumber }, index) => partNumber === index + 1)
	);
}
