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
import { PaymentWallet } from '../../entities/wallets/payment-wallet.entity';
import { walletFlagged } from '../../utils/sanctions/sanctions-strength.util';

export function readyWalletAddress(
	wallet: Pick<PaymentWallet, 'address' | 'sanctionsStatus'> | null
): Address | null {
	return wallet && !walletFlagged(wallet.sanctionsStatus)
		? wallet.address
		: null;
}

export async function readyPayoutWallet(
	manager: EntityManager,
	organizationId: string
): Promise<Address | null> {
	return readyWalletAddress(
		await manager.findOne(PaymentWallet, { organizationId })
	);
}
