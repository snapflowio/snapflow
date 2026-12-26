/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import { PERSISTENT_WORKLOAD_NOT_ALLOWED_MESSAGE } from '../constants/resource-limit-messages.constants';
import { WorkloadErrorCode } from '../enums/workload-error-code.enum';

type WorkloadLimitErrorCode =
	| WorkloadErrorCode.QUOTA_EXCEEDED
	| WorkloadErrorCode.RESOURCE_LIMIT_EXCEEDED
	| WorkloadErrorCode.PERSISTENT_NOT_ALLOWED;

export class WorkloadLimitExceededException extends BadRequestException {
	constructor(
		readonly code: WorkloadLimitErrorCode,
		message: string
	) {
		super({ code, message });
	}

	static quota(message: string): WorkloadLimitExceededException {
		return new WorkloadLimitExceededException(
			WorkloadErrorCode.QUOTA_EXCEEDED,
			message
		);
	}

	static perWorkload(message: string): WorkloadLimitExceededException {
		return new WorkloadLimitExceededException(
			WorkloadErrorCode.RESOURCE_LIMIT_EXCEEDED,
			message
		);
	}

	static persistentNotAllowed(): WorkloadLimitExceededException {
		return new WorkloadLimitExceededException(
			WorkloadErrorCode.PERSISTENT_NOT_ALLOWED,
			PERSISTENT_WORKLOAD_NOT_ALLOWED_MESSAGE
		);
	}
}
