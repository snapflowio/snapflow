/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getCurrentAdapter } from '@better-auth/core/context';
import type { MikroORM } from '@mikro-orm/postgresql';
import type { AuthContext } from 'better-auth';
import { APIError } from 'better-auth/api';
import { TeamWalletOwner } from '../../../settlement/entities/wallets/team-wallet-owner.entity';
import { TeamWalletOwnerStatus } from '../../../settlement/enums/wallets/team-wallet-owner-status.enum';

export const PASSKEY_MODEL = 'passkey';

const PASSKEY_REMOVAL_ERROR = {
	OWNS_WALLET: 'PASSKEY_OWNS_WALLET',
} as const;

export interface PasskeyRemovalDependencies {
	orm: MikroORM;
}

async function removalStrandsTeamWallet(
	{ orm }: PasskeyRemovalDependencies,
	userId: string,
	passkeyId: string
): Promise<boolean> {
	const manager = orm.em.fork();
	const removed = await manager.find(
		TeamWalletOwner,
		{ userId, passkeyId, status: TeamWalletOwnerStatus.ACTIVE },
		{ fields: ['id', 'teamWalletId'] }
	);
	for (const owner of removed) {
		const others = await manager.count(TeamWalletOwner, {
			teamWalletId: owner.teamWalletId,
			id: { $ne: owner.id },
			passkeyId: { $ne: null },
			status: TeamWalletOwnerStatus.ACTIVE,
		});
		if (others === 0) return true;
	}
	return false;
}

export async function removeUserPasskeys(
	{ adapter }: Pick<AuthContext, 'adapter'>,
	userId: string
): Promise<void> {
	const current = await getCurrentAdapter(adapter);
	await current.deleteMany({
		model: PASSKEY_MODEL,
		where: [{ field: 'userId', value: userId }],
	});
}

export async function assertPasskeyRemovable(
	dependencies: PasskeyRemovalDependencies,
	userId: string,
	passkeyId: unknown
): Promise<void> {
	if (typeof passkeyId !== 'string') return;
	if (!(await removalStrandsTeamWallet(dependencies, userId, passkeyId))) {
		return;
	}
	throw APIError.from('BAD_REQUEST', {
		code: PASSKEY_REMOVAL_ERROR.OWNS_WALLET,
		message:
			'This passkey is the last active key of a team wallet; have a team admin approve another member key before deleting it',
	});
}
