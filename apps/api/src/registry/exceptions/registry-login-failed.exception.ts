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
import { RegistryErrorCode } from '../enums/registry-error-code.enum';

export class RegistryLoginFailedException extends BadRequestException {
	constructor(host: string, reason: string) {
		super(
			apiError(
				RegistryErrorCode.LOGIN_FAILED,
				`Login to ${host} failed: ${reason}. Check the registry URL, username and password, then try again.`
			)
		);
	}
}
