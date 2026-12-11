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
import type { TemplateErrorCode } from '../enums/template-error-code.enum';

export class TemplateConflictException extends ConflictException {
	constructor(
		code:
			| TemplateErrorCode.UNAVAILABLE
			| TemplateErrorCode.DEPLOYMENT_STATE_INVALID
			| TemplateErrorCode.DEPLOYMENT_UP_TO_DATE
			| TemplateErrorCode.DEPLOYMENT_VERSION_CHANGED
			| TemplateErrorCode.DEPLOYMENT_NO_PREVIOUS_VERSION
			| TemplateErrorCode.DEPLOYMENT_SLUG_UNAVAILABLE
			| TemplateErrorCode.PUBLIC_PORT_UNAVAILABLE,
		message: string
	) {
		super(apiError(code, message));
	}
}
