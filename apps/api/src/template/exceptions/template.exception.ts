/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	NotFoundException,
	UnprocessableEntityException,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { TemplateErrorCode } from '../enums/template-error-code.enum';

export const TEMPLATE_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(
				TemplateErrorCode.NOT_FOUND,
				'The template was not found. Check its ID in the template catalog.'
			)
		),
	logoNotFound: () =>
		new NotFoundException(
			apiError(
				TemplateErrorCode.LOGO_NOT_FOUND,
				'The template has no logo in this variant.'
			)
		),
	invalid: (reason: string) =>
		new UnprocessableEntityException(
			apiError(
				TemplateErrorCode.INVALID,
				`The template cannot be created: ${reason}`
			)
		),
};
