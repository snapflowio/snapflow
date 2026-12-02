/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';

export interface StrandedMemberWallet {
	organizationId: string;
	userId: string;
}

const STRANDED_MEMBER_WALLETS_SQL = `SELECT DISTINCT wallet."organizationId", wallet."linkedByUserId" AS "userId"
	FROM payment_wallet wallet
	WHERE wallet."linkedByUserId" IS NOT NULL
	  AND NOT EXISTS (
		SELECT 1 FROM member
		WHERE member."organizationId" = wallet."organizationId"
		  AND member."userId" = wallet."linkedByUserId"
	  )`;

export function strandedMemberWallets(
	manager: EntityManager
): Promise<StrandedMemberWallet[]> {
	return manager.execute<StrandedMemberWallet[]>(STRANDED_MEMBER_WALLETS_SQL);
}
