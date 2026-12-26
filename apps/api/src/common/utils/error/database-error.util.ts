/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ForeignKeyConstraintViolationException,
	UniqueConstraintViolationException,
} from '@mikro-orm/core';

export function isUniqueViolation(
	error: unknown,
	constraint?: string
): boolean {
	return (
		error instanceof UniqueConstraintViolationException &&
		(constraint === undefined ||
			('constraint' in error && error.constraint === constraint))
	);
}

export function isForeignKeyViolation(
	error: unknown,
	constraint: string
): boolean {
	return (
		error instanceof ForeignKeyConstraintViolationException &&
		'constraint' in error &&
		error.constraint === constraint
	);
}
