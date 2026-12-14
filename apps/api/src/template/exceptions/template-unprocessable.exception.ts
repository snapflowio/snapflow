/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { UnprocessableEntityException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import type { TemplateErrorCode } from '../enums/template-error-code.enum';

export class TemplateUnprocessableException extends UnprocessableEntityException {
	constructor(
		code:
			| TemplateErrorCode.INPUTS_INVALID
			| TemplateErrorCode.RESOURCES_INVALID
			| TemplateErrorCode.VALUE_UNRESOLVED
			| TemplateErrorCode.LICENCE_NOT_ACCEPTED
			| TemplateErrorCode.VOLUMES_INVALID
			| TemplateErrorCode.UPGRADE_INCOMPATIBLE
			| TemplateErrorCode.ENV_INVALID
			| TemplateErrorCode.PUBLIC_PORTS_INVALID,
		message: string
	) {
		super(apiError(code, message));
	}
}
