/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { VolumeArchiveErrorCode } from '../enums/volume-archive-error-code.enum';

export const VOLUME_ARCHIVE_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(VolumeArchiveErrorCode.NOT_FOUND, 'Volume backup not found')
		),
	turnOffRequired: () =>
		new BadRequestException(
			apiError(
				VolumeArchiveErrorCode.TURN_OFF_REQUIRED,
				'The files of a running database change while they are copied, so the backup might not open again. Turn the service off during the backup.'
			)
		),
	fileFormat: () =>
		new BadRequestException(
			apiError(
				VolumeArchiveErrorCode.FILE_FORMAT,
				'The file is not a volume backup. Use a .tar.gz file that a volume backup wrote.'
			)
		),
	databaseFileRequired: () =>
		new BadRequestException(
			apiError(
				VolumeArchiveErrorCode.DATABASE_FILE_REQUIRED,
				'This file does not hold the data of the database engine this service runs. Restore a volume backup made by the same engine.'
			)
		),
} as const;
