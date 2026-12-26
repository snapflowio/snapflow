/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ConflictException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { ServiceErrorCode } from '../enums/service-error-code.enum';

export const SERVICE_CONFLICTS = {
	nameTaken: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.NAME_TAKEN,
				'A service with this name already exists in the environment. Choose another name.'
			)
		),
	appNameTaken: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.APP_NAME_TAKEN,
				"Service with this 'AppName' already exists"
			)
		),
	envChanged: () =>
		new ConflictException(
			apiError(
				ServiceErrorCode.ENV_CHANGED,
				'These variables changed since you opened them. Load the current text and apply your change again.'
			)
		),
} as const;
