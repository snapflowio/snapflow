/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { TeamWalletOwnerStatus } from '../../enums/wallets/team-wallet-owner-status.enum';

export interface FormerMember {
	organizationId: string;
	userId: string | null;
}

export function formerMembersWithWallets(
	manager: EntityManager
): Promise<FormerMember[]> {
	return manager.execute<FormerMember[]>(
		`SELECT linked."organizationId", linked."userId"
		 FROM (
			SELECT wallet."organizationId", owner."userId"
			FROM team_wallet_owner owner
			JOIN team_wallet wallet ON wallet.id = owner."teamWalletId"
			WHERE owner.status IN (?, ?)
			UNION
			SELECT "organizationId", "linkedByUserId" FROM payment_wallet
		 ) linked
		 JOIN organization ON organization.id = linked."organizationId"
			AND organization."deletedAt" IS NULL
		 WHERE linked."userId" IS NULL
			OR NOT EXISTS (
				SELECT 1 FROM member
				WHERE member."organizationId" = linked."organizationId"
					AND member."userId" = linked."userId"
			)`,
		[TeamWalletOwnerStatus.PENDING_ADD, TeamWalletOwnerStatus.ACTIVE]
	);
}
