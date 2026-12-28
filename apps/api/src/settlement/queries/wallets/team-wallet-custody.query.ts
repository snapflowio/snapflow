/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address } from 'viem';
import type { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import { RecoveryStatus } from '../../enums/wallets/recovery-status.enum';
import { TeamWalletOwnerStatus } from '../../enums/wallets/team-wallet-owner-status.enum';

export async function registeredTeamWalletOwners(
	manager: EntityManager,
	wallet: Pick<
		TeamWallet,
		'id' | 'organizationId' | 'recoveryStatus' | 'recoveryOwnerAddress'
	>
): Promise<Address[]> {
	const rows = await manager.execute<{ address: Address }[]>(
		`SELECT owner."signerAddress" AS address
		 FROM team_wallet_owner owner
		 WHERE owner."teamWalletId" = ?
		   AND (owner.status = ? OR (owner.status <> ? AND EXISTS (
			 SELECT 1 FROM member
			 WHERE member."userId" = owner."userId" AND member."organizationId" = ?
		   )))`,
		[
			wallet.id,
			TeamWalletOwnerStatus.PENDING_REMOVAL,
			TeamWalletOwnerStatus.REMOVED,
			wallet.organizationId,
		]
	);
	const owners = rows.map(({ address }) => address);
	return wallet.recoveryStatus !== RecoveryStatus.NONE &&
		wallet.recoveryOwnerAddress
		? [...owners, wallet.recoveryOwnerAddress]
		: owners;
}
