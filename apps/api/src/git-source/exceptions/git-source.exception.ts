/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	NotFoundException,
	RequestTimeoutException,
} from '@nestjs/common';
import { BYTES_PER_GIB } from '@snapflow/schemas/common/constants/byte.constants';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { GitSourceErrorCode } from '../enums/git-source-error-code.enum';

const largeFileError = (oid: string, reason: string) =>
	new BadRequestException(
		apiError(
			GitSourceErrorCode.LARGE_FILE_UNAVAILABLE,
			`Could not download the Git LFS file ${oid}: ${reason}.`
		)
	);

export const GIT_SOURCE_ERRORS = {
	providerMismatch: (type: string) =>
		new BadRequestException(
			apiError(
				GitSourceErrorCode.PROVIDER_MISMATCH,
				`The selected git provider is not a ${type} provider. Select a ${type} provider, then try again.`
			)
		),
	notBrowsable: () =>
		new BadRequestException(
			apiError(
				GitSourceErrorCode.NOT_BROWSABLE,
				'The service does not deploy from a git repository. Save a git source with its branch, then try again.'
			)
		),
	directoryNotFound: (path: string) =>
		new NotFoundException(
			apiError(
				GitSourceErrorCode.DIRECTORY_NOT_FOUND,
				path
					? `The repository has no directory ${path}.`
					: 'The repository has no files.'
			)
		),
	fileNotFound: (path: string) =>
		new NotFoundException(
			apiError(
				GitSourceErrorCode.FILE_NOT_FOUND,
				`The repository has no file ${path}.`
			)
		),
	fetchFailed: (cause: Error) =>
		new BadRequestException(
			apiError(
				GitSourceErrorCode.FETCH_FAILED,
				`Could not fetch the repository: ${cause.message}`
			),
			{ cause }
		),
	fetchTimedOut: (timeoutMilliseconds: number) =>
		new RequestTimeoutException(
			apiError(
				GitSourceErrorCode.FETCH_TIMED_OUT,
				`Fetching the repository did not finish within ${timeoutMilliseconds / MILLISECONDS_PER_MINUTE} minutes and was stopped.`
			)
		),
	tooLarge: (maximumBytes: number) =>
		new BadRequestException(
			apiError(
				GitSourceErrorCode.TOO_LARGE,
				`The repository needs more than ${maximumBytes / BYTES_PER_GIB} GiB. Remove large files from it, then try again.`
			)
		),
	tooLargeToBrowse: (maximumBytes: number) =>
		new BadRequestException(
			apiError(
				GitSourceErrorCode.TOO_LARGE,
				`it needs more than ${maximumBytes / BYTES_PER_GIB} GiB of space, which is too large to show its files here. Deployments of it are not affected`
			)
		),
	browseFailed: (reason: string) =>
		new BadRequestException(
			apiError(
				GitSourceErrorCode.BROWSE_FAILED,
				`Could not read the repository: ${reason}`
			)
		),
	browseTimedOut: () =>
		new RequestTimeoutException(
			apiError(
				GitSourceErrorCode.BROWSE_TIMED_OUT,
				'Reading the repository took too long and was stopped. Try again in a minute.'
			)
		),
	largeFileUnavailable: (oid: string, reason = 'the server does not have it') =>
		largeFileError(oid, reason),
	largeFileCorrupt: (oid: string) =>
		largeFileError(oid, 'the server sent different content'),
	largeFileRefused: (host: string, status: number) =>
		new BadRequestException(
			apiError(
				GitSourceErrorCode.LARGE_FILE_UNAVAILABLE,
				`Could not download a Git LFS file: ${host} answered with status ${status}.`
			)
		),
} as const;
