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
import { AutoTopUp } from '../entities/auto-top-up.entity';
import { EscrowAutoTopUp } from '../entities/escrow-auto-top-up.entity';
import { PaymentWallet } from '../entities/payment-wallet.entity';
import { AutoTopUpStatus } from '../enums/auto-top-up-status.enum';
import { PaymentWalletPurpose } from '../enums/payment-wallet-purpose.enum';
import type { EscrowIdentity } from '../types/escrow.types';
import {
	autoTopUpPaused,
	autoTopUpStatus,
} from '../utils/auto-top-up/auto-top-up.util';

export interface AutoTopUpState {
	operation: AutoTopUp | null;
	walletAddress: Address | null;
	limits: EscrowAutoTopUp | null;
	previousLimits: EscrowAutoTopUp | null;
	status: AutoTopUpStatus;
}

export interface ActiveAutoTopUp {
	organizationId: string;
	walletAddress: Address;
	limits: EscrowAutoTopUp;
	operation: AutoTopUp | null;
}

async function earlierRouterLimits(
	manager: EntityManager,
	router: EscrowIdentity,
	customerAddress: Address
): Promise<EscrowAutoTopUp | null> {
	return manager.findOne(
		EscrowAutoTopUp,
		{
			chainId: router.chainId,
			customerAddress,
			contractAddress: { $ne: router.contractAddress },
		},
		{ orderBy: { termsSetAt: 'desc' } }
	);
}

export async function autoTopUpState(
	manager: EntityManager,
	router: EscrowIdentity,
	organizationId: string
): Promise<AutoTopUpState> {
	const [operation, wallet] = await Promise.all([
		manager.findOne(AutoTopUp, { organizationId }),
		manager.findOne(PaymentWallet, {
			organizationId,
			purpose: PaymentWalletPurpose.FUNDING,
		}),
	]);
	const limits = wallet
		? await manager.findOne(EscrowAutoTopUp, {
				...router,
				customerAddress: wallet.address,
			})
		: null;
	const previousLimits =
		wallet && !limits
			? await earlierRouterLimits(manager, router, wallet.address)
			: null;
	return {
		operation,
		walletAddress: wallet?.address ?? null,
		limits,
		previousLimits,
		status: autoTopUpStatus(operation, limits),
	};
}

export async function activeAutoTopUps(
	manager: EntityManager,
	router: EscrowIdentity
): Promise<ActiveAutoTopUp[]> {
	const limits = await manager.find(EscrowAutoTopUp, router);
	if (limits.length === 0) return [];
	const wallets = await manager.find(PaymentWallet, {
		purpose: PaymentWalletPurpose.FUNDING,
		address: { $in: limits.map(({ customerAddress }) => customerAddress) },
	});
	const operations = await manager.find(AutoTopUp, {
		organizationId: { $in: wallets.map((wallet) => wallet.organizationId) },
	});
	const operationOf = new Map(
		operations.map((operation) => [operation.organizationId, operation])
	);
	const limitsOf = new Map(limits.map((each) => [each.customerAddress, each]));
	return wallets.flatMap((wallet): ActiveAutoTopUp[] => {
		const walletLimits = limitsOf.get(wallet.address);
		const operation = operationOf.get(wallet.organizationId) ?? null;
		if (!walletLimits || autoTopUpPaused(operation, walletLimits)) return [];
		return [
			{
				organizationId: wallet.organizationId,
				walletAddress: wallet.address,
				limits: walletLimits,
				operation,
			},
		];
	});
}

export async function autoTopUpHealthy(
	manager: EntityManager,
	router: EscrowIdentity,
	organizationId: string
): Promise<boolean> {
	const { status } = await autoTopUpState(manager, router, organizationId);
	return status === AutoTopUpStatus.ON;
}
