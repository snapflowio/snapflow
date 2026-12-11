/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NotFoundException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { TemplateErrorCode } from '../enums/template-error-code.enum';

export class TemplateVersionNotFoundException extends NotFoundException {
	constructor(templateId: string, versionKey: string) {
		super(
			apiError(
				TemplateErrorCode.VERSION_NOT_FOUND,
				`Template ${templateId} has no version ${versionKey}. List the template versions to see the known keys.`
			)
		);
	}
}
