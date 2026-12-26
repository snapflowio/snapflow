/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import {
	IDEMPOTENCY_KEY_HEADER,
	IDEMPOTENCY_KEY_PATTERN,
	IDEMPOTENCY_KEY_REQUIREMENT,
} from '@snapflow/schemas/common/constants/idempotency.constants';
import { IDEMPOTENCY_PROBLEM_CODE } from '../constants/idempotency.constants';

export function parseIdempotencyKey(value: unknown): string {
	if (typeof value !== 'string' || value.length === 0) {
		throw new BadRequestException({
			code: IDEMPOTENCY_PROBLEM_CODE.KEY_REQUIRED,
			message: `${IDEMPOTENCY_KEY_HEADER} is required for this mutation`,
		});
	}
	if (!IDEMPOTENCY_KEY_PATTERN.test(value)) {
		throw new BadRequestException({
			code: IDEMPOTENCY_PROBLEM_CODE.KEY_INVALID,
			message: IDEMPOTENCY_KEY_REQUIREMENT,
		});
	}
	return value;
}
