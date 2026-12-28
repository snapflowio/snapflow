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
import { FAILED_TRANSACTION_STATUSES } from '../../constants/router-operation.constants';
import { AutoTopUp } from '../../entities/auto-top-up/auto-top-up.entity';
import { EscrowAutoTopUp } from '../../entities/escrow/escrow-auto-top-up.entity';
import { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import { AutoTopUpStatus } from '../../enums/auto-top-up/auto-top-up-status.enum';
import type { EscrowIdentity } from '../../types/escrow.types';
import {
	autoTopUpPaused,
	autoTopUpStatus,
} from '../../utils/auto-top-up/auto-top-up.util';

export interface PayerAutoTopUpState {
	payerAddress: Address;
	operation: AutoTopUp | null;
	limits: EscrowAutoTopUp | null;
	previousLimits: EscrowAutoTopUp | null;
	status: AutoTopUpStatus;
}

interface AutoTopUpsState {
	walletAddress: Address | null;
	items: PayerAutoTopUpState[];
}

export interface ActiveAutoTopUp {
	organizationId: string;
	payerAddress: Address;
	walletAddress: Address;
	limits: EscrowAutoTopUp;
	operation: AutoTopUp;
}

function operationKey(organizationId: string, payerAddress: Address): string {
	return `${organizationId}:${payerAddress}`;
}

function payerState(
	payerAddress: Address,
	operation: AutoTopUp | null,
	limits: EscrowAutoTopUp | null,
	previousLimits: EscrowAutoTopUp | null
): PayerAutoTopUpState {
	return {
		payerAddress,
		operation,
		limits,
		previousLimits: limits ? null : previousLimits,
		status: autoTopUpStatus(operation, limits),
	};
}

export async function autoTopUpsState(
	manager: EntityManager,
	router: EscrowIdentity,
	organizationId: string
): Promise<AutoTopUpsState> {
	const [operations, wallet] = await Promise.all([
		manager.find(
			AutoTopUp,
			{ organizationId },
			{ orderBy: { createdAt: 'asc' } }
		),
		manager.findOne(TeamWallet, { chainId: router.chainId, organizationId }),
	]);
	const [limits, earlier] = wallet
		? await Promise.all([
				manager.find(
					EscrowAutoTopUp,
					{ ...router, customerAddress: wallet.safeAddress },
					{ orderBy: { termsSetAt: 'asc' } }
				),
				manager.find(
					EscrowAutoTopUp,
					{
						chainId: router.chainId,
						customerAddress: wallet.safeAddress,
						contractAddress: { $ne: router.contractAddress },
					},
					{ orderBy: { termsSetAt: 'desc' } }
				),
			])
		: [[], []];
	const limitsOf = new Map(limits.map((each) => [each.payerAddress, each]));
	const operationOf = new Map(
		operations.map((operation) => [operation.payerAddress, operation])
	);
	const previousOf = new Map<Address, EscrowAutoTopUp>();
	for (const each of earlier) {
		if (!previousOf.has(each.payerAddress)) {
			previousOf.set(each.payerAddress, each);
		}
	}
	const payers = [
		...new Set([
			...limitsOf.keys(),
			...operationOf.keys(),
			...previousOf.keys(),
		]),
	];
	return {
		walletAddress: wallet?.safeAddress ?? null,
		items: payers.map((payer) =>
			payerState(
				payer,
				operationOf.get(payer) ?? null,
				limitsOf.get(payer) ?? null,
				previousOf.get(payer) ?? null
			)
		),
	};
}

export async function autoTopUpState(
	manager: EntityManager,
	router: EscrowIdentity,
	organizationId: string,
	payerAddress: Address
): Promise<{ walletAddress: Address | null; item: PayerAutoTopUpState }> {
	const { walletAddress, items } = await autoTopUpsState(
		manager,
		router,
		organizationId
	);
	return {
		walletAddress,
		item:
			items.find((each) => each.payerAddress === payerAddress) ??
			payerState(payerAddress, null, null, null),
	};
}

export async function activeAutoTopUps(
	manager: EntityManager,
	router: EscrowIdentity
): Promise<ActiveAutoTopUp[]> {
	const limits = await manager.find(EscrowAutoTopUp, router, {
		orderBy: { termsSetAt: 'asc' },
	});
	if (limits.length === 0) return [];
	const organizationOf = new Map(
		(
			await manager.find(TeamWallet, {
				chainId: router.chainId,
				safeAddress: {
					$in: [...new Set(limits.map((each) => each.customerAddress))],
				},
			})
		).flatMap(({ organizationId, safeAddress }) =>
			organizationId ? [[safeAddress, organizationId] as const] : []
		)
	);
	const operations = await manager.find(AutoTopUp, {
		organizationId: { $in: [...new Set(organizationOf.values())] },
	});
	const operationOf = new Map(
		operations.map((operation) => [
			operationKey(operation.organizationId, operation.payerAddress),
			operation,
		])
	);
	return limits.flatMap((each): ActiveAutoTopUp[] => {
		const organizationId = organizationOf.get(each.customerAddress);
		if (!organizationId) return [];
		const operation = operationOf.get(
			operationKey(organizationId, each.payerAddress)
		);
		if (!operation || autoTopUpPaused(operation)) return [];
		return [
			{
				organizationId,
				payerAddress: each.payerAddress,
				walletAddress: each.customerAddress,
				limits: each,
				operation,
			},
		];
	});
}

export async function topUpSentSince(
	manager: EntityManager,
	organizationId: string,
	since: Date
): Promise<boolean> {
	const sent = await manager.find(
		AutoTopUp,
		{ organizationId, lastTransactionHash: { $ne: null }, failure: null },
		{ fields: ['lastTransactionHash'] }
	);
	if (sent.length === 0) return false;
	const live = await manager.count(SettlementTransaction, {
		transactionHash: {
			$in: sent.flatMap(({ lastTransactionHash }) => lastTransactionHash ?? []),
		},
		status: { $nin: [...FAILED_TRANSACTION_STATUSES] },
		sentAt: { $gte: since },
	});
	return live > 0;
}
