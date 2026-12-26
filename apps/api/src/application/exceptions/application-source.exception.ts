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
	NotFoundException,
} from '@nestjs/common';
import { APPLICATION_LIMITS } from '@snapflow/schemas/application/constants/application.constants';
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { apiError } from '../../common/utils/error/api-error.util';
import { ApplicationErrorCode } from '../enums/application-error-code.enum';

export const APPLICATION_SOURCE_ERRORS = {
	notDeployable: () =>
		new BadRequestException(
			apiError(
				ApplicationErrorCode.SOURCE_NOT_DEPLOYABLE,
				'The application has no source to deploy. Save a docker image, a git repository with its branch, a Dockerfile or a zip file, then deploy again.'
			)
		),
	buildSettingsInvalid: (fields: readonly string[]) =>
		new BadRequestException(
			apiError(
				ApplicationErrorCode.BUILD_SETTINGS_INVALID,
				`Invalid build settings (${fields.join(', ')}). Update them and deploy again.`
			)
		),
	dockerfileChanged: () =>
		new ConflictException(
			apiError(
				ApplicationErrorCode.DOCKERFILE_CHANGED,
				'The Dockerfile changed since you opened it. Load the current file and apply your change again.'
			)
		),
	dropNotUploaded: () =>
		new NotFoundException(
			apiError(
				ApplicationErrorCode.DROP_NOT_UPLOADED,
				'The zip file was not uploaded. Upload it, then try again.'
			)
		),
	dropTooLarge: () =>
		new BadRequestException(
			apiError(
				ApplicationErrorCode.DROP_TOO_LARGE,
				`A zip file can have at most ${formatBytes(APPLICATION_LIMITS.DROP_ARCHIVE_BYTES)}. Remove files the build does not need, then upload it again.`
			)
		),
	dropNotZip: () =>
		new BadRequestException(
			apiError(
				ApplicationErrorCode.DROP_NOT_ZIP,
				'The uploaded file is not a zip file with content. Upload a zip file of the project.'
			)
		),
} as const;
