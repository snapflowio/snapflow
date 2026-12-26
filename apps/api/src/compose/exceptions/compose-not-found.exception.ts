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
import { ComposeErrorCode } from '../enums/compose-error-code.enum';

export class ComposeNotFoundException extends NotFoundException {
	constructor() {
		super(apiError(ComposeErrorCode.NOT_FOUND, 'Compose project not found'));
	}
}
