/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { applyDecorators, HttpCode, type HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

type EmptyStatus = HttpStatus.NO_CONTENT | HttpStatus.ACCEPTED;

interface ApiEmptyResponseOptions {
	status: EmptyStatus;
	description?: string;
}

export function ApiEmptyResponse({
	status,
	description,
}: ApiEmptyResponseOptions): MethodDecorator {
	return applyDecorators(
		HttpCode(status),
		ApiResponse({ status, description })
	);
}
