/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { APIError } from 'better-auth/api';
import type * as z from 'zod';

interface IdentityFieldError {
	code: string;
	message: string;
}

export function parseIdentityField<Schema extends z.ZodType>(
	schema: Schema,
	value: unknown,
	error: IdentityFieldError
): z.output<Schema> {
	const parsed = schema.safeParse(value);
	if (parsed.success) return parsed.data;
	throw APIError.from('BAD_REQUEST', {
		code: error.code,
		message: parsed.error.issues[0]?.message ?? error.message,
	});
}
