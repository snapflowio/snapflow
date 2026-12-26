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
	ConflictException,
	RequestTimeoutException,
	ServiceUnavailableException,
} from '@nestjs/common';
import { SOURCE_READER_RESOURCES } from '../../build/constants/build.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { ComposeErrorCode } from '../enums/compose-error-code.enum';

const NO_RESULT_REASON = 'the machine did not report a result';
const REQUIRED_VARIABLE_HINT = 'set it and deploy again';

export const COMPOSE_ERRORS = {
	notDeployable: () =>
		new BadRequestException(
			apiError(
				ComposeErrorCode.SOURCE_NOT_DEPLOYABLE,
				'The Compose project has no source to deploy. Write a Compose file or choose a repository and a branch, then deploy again.'
			)
		),
	fileChanged: () =>
		new ConflictException(
			apiError(
				ComposeErrorCode.FILE_CHANGED,
				'The Compose file changed since you opened it. Load the current file and apply your change again.'
			)
		),
	fileInvalid: (problems: readonly string[]) =>
		new BadRequestException(
			apiError(
				ComposeErrorCode.FILE_INVALID,
				`The Compose file cannot run on Snapflow: ${problems.join('; ')}.`
			)
		),
	fileUnreadable: (reason: string) =>
		new BadRequestException(
			apiError(
				ComposeErrorCode.FILE_UNREADABLE,
				`Could not read the Compose file: ${reason}`
			)
		),
	variableRequired: (name: string, message: string) =>
		new BadRequestException(
			apiError(
				ComposeErrorCode.VARIABLE_REQUIRED,
				`The environment variable ${name} is required: ${message || REQUIRED_VARIABLE_HINT}.`
			)
		),
	secretOutsideEnv: (uses: readonly string[]) =>
		new BadRequestException(
			apiError(
				ComposeErrorCode.SECRET_OUTSIDE_ENV,
				`Organization secrets can only be used in environment variables, build arguments, the entrypoint and the command. Move them out of ${uses.join(', ')}.`
			)
		),
	preparationFailed: (reason: string | null) =>
		new BadRequestException(
			apiError(
				ComposeErrorCode.PREPARATION_FAILED,
				`Could not read the Compose file: ${reason || NO_RESULT_REASON}`
			)
		),
	noCapacity: () =>
		new ServiceUnavailableException(
			apiError(
				ComposeErrorCode.NO_CAPACITY,
				`The machine has no room to read the Compose file. It needs ${SOURCE_READER_RESOURCES.cpu} vCPU, ${SOURCE_READER_RESOURCES.memory} GiB of memory and ${SOURCE_READER_RESOURCES.disk} GiB of disk for a moment. Stop another service on the machine or choose a larger machine, then deploy again.`
			)
		),
	preparationTimedOut: () =>
		new RequestTimeoutException(
			apiError(
				ComposeErrorCode.PREPARATION_TIMED_OUT,
				'Reading the Compose file took too long and was stopped. Deploy again to retry.'
			)
		),
} as const;
