/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpException, HttpStatus } from '@nestjs/common';
import { z } from 'zod';
import {
	AWS_SERVER_FAULT,
	TRANSIENT_NETWORK_ERROR_CODES,
} from '../constants/job-execution.constants';

const ErrorShapeSchema = z.object({
	code: z.unknown().optional(),
	cause: z.unknown().optional(),
	$fault: z.unknown().optional(),
	$retryable: z.unknown().optional(),
});

type ErrorShape = z.infer<typeof ErrorShapeSchema>;

function someCause(
	error: unknown,
	matches: (shape: ErrorShape, error: unknown) => boolean
): boolean {
	const visited = new Set<unknown>();
	let current = error;
	while (current !== undefined && !visited.has(current)) {
		visited.add(current);
		const shape = ErrorShapeSchema.safeParse(current);
		if (!shape.success) return false;
		if (matches(shape.data, current)) return true;
		current = shape.data.cause;
	}
	return false;
}

function hasNetworkCode({ code }: ErrorShape): boolean {
	return typeof code === 'string' && TRANSIENT_NETWORK_ERROR_CODES.has(code);
}

function isServerFault(shape: ErrorShape, error: unknown): boolean {
	if (error instanceof HttpException) {
		return error.getStatus() >= HttpStatus.INTERNAL_SERVER_ERROR;
	}
	return shape.$fault === AWS_SERVER_FAULT || shape.$retryable !== undefined;
}

export function hasTransientNetworkCode(error: unknown): boolean {
	return someCause(error, hasNetworkCode);
}

export function isTransientPlatformError(error: unknown): boolean {
	return someCause(
		error,
		(shape, current) => hasNetworkCode(shape) || isServerFault(shape, current)
	);
}

export function rejectTransient<T>(
	settled: readonly PromiseSettledResult<T>[]
): void {
	const transient = settled.find(
		(result): result is PromiseRejectedResult =>
			result.status === 'rejected' && isTransientPlatformError(result.reason)
	);
	if (transient) throw transient.reason;
}
