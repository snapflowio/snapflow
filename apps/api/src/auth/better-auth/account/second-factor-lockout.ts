/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GenericEndpointContext } from 'better-auth';
import { APIError } from 'better-auth/api';
import { TWO_FACTOR_ERROR_CODES } from 'better-auth/plugins';
import { addMilliseconds } from '../../../common/utils/time.util';
import { SECOND_FACTOR_LOCKOUT } from '../../constants/auth-security.constants';

type AuthAdapter = GenericEndpointContext['context']['adapter'];

interface SecondFactorFailures {
	failedVerificationCount: number;
	lockedUntil: Date | null;
}

const TWO_FACTOR_MODEL = 'twoFactor';

const INVALID_SECOND_FACTOR_CODES: ReadonlySet<unknown> = new Set([
	TWO_FACTOR_ERROR_CODES.INVALID_CODE.code,
	TWO_FACTOR_ERROR_CODES.INVALID_BACKUP_CODE.code,
]);

const ownSecondFactor = (userId: string) => [
	{ field: 'userId', value: userId },
];

export async function assertSecondFactorNotLocked(
	adapter: AuthAdapter,
	userId: string
): Promise<void> {
	const stored = await adapter.findOne<SecondFactorFailures>({
		model: TWO_FACTOR_MODEL,
		where: ownSecondFactor(userId),
	});
	if (!stored?.lockedUntil || stored.lockedUntil <= new Date()) return;
	throw APIError.from(
		'TOO_MANY_REQUESTS',
		TWO_FACTOR_ERROR_CODES.ACCOUNT_TEMPORARILY_LOCKED
	);
}

export async function recordSecondFactorFailure(
	adapter: AuthAdapter,
	userId: string,
	error: APIError
): Promise<void> {
	if (!INVALID_SECOND_FACTOR_CODES.has(error.body?.code)) return;
	const counted = await adapter.incrementOne<SecondFactorFailures>({
		model: TWO_FACTOR_MODEL,
		where: ownSecondFactor(userId),
		increment: { failedVerificationCount: 1 },
	});
	if (
		!counted ||
		counted.failedVerificationCount < SECOND_FACTOR_LOCKOUT.maximumFailures
	) {
		return;
	}
	await adapter.update({
		model: TWO_FACTOR_MODEL,
		where: ownSecondFactor(userId),
		update: {
			failedVerificationCount: 0,
			lockedUntil: addMilliseconds(
				new Date(),
				SECOND_FACTOR_LOCKOUT.durationMilliseconds
			),
		},
	});
}

export async function clearSecondFactorFailures(
	adapter: AuthAdapter,
	userId: string
): Promise<void> {
	await adapter.update({
		model: TWO_FACTOR_MODEL,
		where: ownSecondFactor(userId),
		update: { failedVerificationCount: 0, lockedUntil: null },
	});
}
