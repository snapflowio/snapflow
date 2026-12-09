/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpException } from '@nestjs/common';
import { truncateErrorMessage } from '../../common/utils/error/truncate-error-message.util';
import type { Job } from '../../machine-job/entities/job.entity';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';
import { SYNC_INTERNAL_ERROR_REASON } from '../constants/errors-for-recovery.constants';

export function sanitizeSandboxError(error: unknown): string {
	return error instanceof HttpException
		? truncateErrorMessage(error.message)
		: SYNC_INTERNAL_ERROR_REASON;
}

export function isRecoverableJobFailure(
	job: Pick<Job, 'executionResult'>
): boolean {
	return (
		job.executionResult?.errorCode === JobErrorCode.GUEST_STORAGE_EXHAUSTED
	);
}
