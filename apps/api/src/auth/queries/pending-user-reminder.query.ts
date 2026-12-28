/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { UserAccessStatus } from '../../user/enums/user-access-status.enum';

export async function pendingUsersToRemind(
	manager: EntityManager,
	{
		signedUpBefore,
		reminderKeyPrefix,
		limit,
	}: { signedUpBefore: Date; reminderKeyPrefix: string; limit: number }
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT account.id
		 FROM "user" account
		 WHERE account."accessStatus" = ?
		   AND account."createdAt" < ?
		   AND NOT EXISTS (
			SELECT 1 FROM realtime_outbox_deduplication claim
			WHERE claim."deduplicationKey" = ? || account.id::text
		   )
		 ORDER BY account."createdAt", account.id
		 LIMIT ?`,
		[UserAccessStatus.PENDING, signedUpBefore, reminderKeyPrefix, limit]
	);
	return rows.map(({ id }) => id);
}
