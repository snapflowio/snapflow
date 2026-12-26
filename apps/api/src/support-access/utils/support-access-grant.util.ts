/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { addSeconds } from '../../common/utils/time.util';
import type { SupportAccessGrant } from '../entities/support-access-grant.entity';
import { SupportAccessGrantKind } from '../enums/support-access-grant-kind.enum';

export function isSupportAccessGrantActive(
	grant: Pick<
		SupportAccessGrant,
		'kind' | 'approvedAt' | 'revokedAt' | 'expiresAt'
	>,
	now: Date
): boolean {
	return (
		grant.revokedAt === null &&
		grant.expiresAt > now &&
		(grant.kind === SupportAccessGrantKind.CUSTOMER ||
			grant.approvedAt !== null)
	);
}

export function supportAccessExpiry(now: Date, durationHours: number): Date {
	return addSeconds(now, durationHours * SECONDS_PER_HOUR);
}

export function grantActorIds(grants: readonly SupportAccessGrant[]): string[] {
	return [
		...new Set(
			grants.flatMap((grant) =>
				[
					grant.grantedBy,
					grant.requestedBy,
					grant.approvedBy,
					grant.revokedBy,
				].filter((userId): userId is string => userId !== null)
			)
		),
	];
}
