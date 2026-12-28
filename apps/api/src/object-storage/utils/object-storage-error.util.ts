/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NotFound, S3ServiceException } from '@aws-sdk/client-s3';
import { HttpStatus } from '@nestjs/common';

const RETRYABLE_CLIENT_STATUSES: ReadonlySet<number> = new Set([
	HttpStatus.REQUEST_TIMEOUT,
	HttpStatus.TOO_MANY_REQUESTS,
]);

export function isObjectNotFound(error: unknown): boolean {
	return (
		error instanceof NotFound ||
		(error instanceof S3ServiceException &&
			error.$metadata.httpStatusCode === HttpStatus.NOT_FOUND)
	);
}

export function isRejectedByObjectStorage(error: unknown): boolean {
	if (!(error instanceof S3ServiceException)) return false;
	const status = error.$metadata.httpStatusCode;
	return (
		status !== undefined &&
		status >= HttpStatus.BAD_REQUEST &&
		status < HttpStatus.INTERNAL_SERVER_ERROR &&
		!RETRYABLE_CLIENT_STATUSES.has(status)
	);
}
