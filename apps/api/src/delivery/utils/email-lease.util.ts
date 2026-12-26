/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { EMAIL_DELIVERY_POLICY } from '../../infra/email/constants/email.constants';

export function emailLeaseSeconds(
	requestTimeoutMilliseconds: number | undefined,
	rounds = 1
): number {
	const { maxAttempts, backoff } = EMAIL_DELIVERY_POLICY;
	const longestSendMilliseconds =
		maxAttempts * ((requestTimeoutMilliseconds ?? 0) + backoff.capMilliseconds);
	return Math.ceil(
		(rounds * longestSendMilliseconds) / MILLISECONDS_PER_SECOND
	);
}
