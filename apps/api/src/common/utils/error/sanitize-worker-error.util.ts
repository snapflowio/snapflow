/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpException } from '@nestjs/common';
import { truncateErrorMessage } from './truncate-error-message.util';

export function sanitizeWorkerError(
	error: unknown,
	internalReason: string
): string {
	return error instanceof HttpException
		? truncateErrorMessage(error.message)
		: internalReason;
}
