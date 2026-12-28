/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { PROJECT_TRANSFER_LIMITS } from '../constants/project-transfer.constants';
import { ProjectTransferErrorCode } from '../enums/project-transfer-error-code.enum';

export const PROJECT_TRANSFER_ERRORS = {
	fileInvalid: () =>
		new BadRequestException(
			apiError(
				ProjectTransferErrorCode.FILE_INVALID,
				'This file is not a valid Snapflow project export.'
			)
		),
	fileTooNew: () =>
		new BadRequestException(
			apiError(
				ProjectTransferErrorCode.FILE_TOO_NEW,
				'This file was exported by a newer version of Snapflow and cannot be imported here.'
			)
		),
	fileLocked: () =>
		new BadRequestException(
			apiError(
				ProjectTransferErrorCode.FILE_LOCKED,
				'The passphrase is wrong, or the file is damaged.'
			)
		),
	tooLarge: () =>
		new BadRequestException(
			apiError(
				ProjectTransferErrorCode.TOO_LARGE,
				`One file holds at most ${PROJECT_TRANSFER_LIMITS.SERVICES} services and ${PROJECT_TRANSFER_LIMITS.ENVIRONMENTS} environments, and a limited amount of settings. Export fewer services at a time.`
			)
		),
} as const;
