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
import { EscrowAccount } from '../../entities/escrow/escrow-account.entity';
import { VoucherLimit } from '../../enums/vouchers/voucher-limit.enum';
import type { EscrowIdentity } from '../../types/escrow.types';
import { hasOpenSanctionsCase } from '../sanctions/open-sanctions-case.query';

export type AccountRefusal =
	| typeof VoucherLimit.ACCOUNT_SUSPENDED
	| typeof VoucherLimit.DEPOSITS_DENIED
	| typeof VoucherLimit.SANCTIONS_CASE;

interface RefusalParties {
	escrow: EscrowIdentity;
	customerAddress: Address;
	organizationId: string;
}

export async function accountRefusal(
	manager: EntityManager,
	{ escrow, customerAddress, organizationId }: RefusalParties,
	chainNow: Date
): Promise<AccountRefusal | null> {
	if (await hasOpenSanctionsCase(manager, organizationId)) {
		return VoucherLimit.SANCTIONS_CASE;
	}
	const account = await manager.findOne(
		EscrowAccount,
		{
			chainId: escrow.chainId,
			contractAddress: escrow.contractAddress,
			address: customerAddress,
		},
		{ fields: ['suspensionEndsAt', 'depositDeniedAt'] }
	);
	if (account?.depositDeniedAt) return VoucherLimit.DEPOSITS_DENIED;
	if (account?.suspensionEndsAt && account.suspensionEndsAt > chainNow) {
		return VoucherLimit.ACCOUNT_SUSPENDED;
	}
	return null;
}
