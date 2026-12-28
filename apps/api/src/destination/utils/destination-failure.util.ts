/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NoSuchBucket, S3ServiceException } from '@aws-sdk/client-s3';
import { HttpStatus } from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';
import { DESTINATION_FAILURE_MAXIMUM_LENGTH } from '../constants/destination.constants';

const TIMEOUT_ERROR_NAMES: ReadonlySet<string> = new Set([
	'AbortError',
	'TimeoutError',
]);

const TRAILING_PERIODS = /\.+$/;

const REASON = {
	BUCKET_MISSING: 'the bucket does not exist',
	ELSEWHERE: 'the bucket belongs to another region or endpoint',
	TIMEOUT: 'the endpoint did not answer in time',
	NOT_S3: 'the endpoint did not answer like an S3 API',
} as const;

function serviceFailure(error: S3ServiceException): string {
	const status = error.$metadata.httpStatusCode;
	if (error.name === NoSuchBucket.name) return REASON.BUCKET_MISSING;
	if (
		status !== undefined &&
		status >= HttpStatus.AMBIGUOUS &&
		status < HttpStatus.BAD_REQUEST
	) {
		return REASON.ELSEWHERE;
	}
	return failureText(`${error.name}: ${error.message}`);
}

function failureText(message: string): string {
	return message
		.slice(0, DESTINATION_FAILURE_MAXIMUM_LENGTH)
		.replace(TRAILING_PERIODS, '');
}

export function destinationFailure(error: unknown): string {
	if (error instanceof S3ServiceException) {
		return serviceFailure(error);
	}
	if (error instanceof Error) {
		if (TIMEOUT_ERROR_NAMES.has(error.name)) return REASON.TIMEOUT;
		if ('$response' in error) return REASON.NOT_S3;
	}
	return failureText(errorMessage(error));
}
