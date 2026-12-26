/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { type Address, getAddress } from 'viem';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { EscrowAutoTopUp } from '../../entities/escrow/escrow-auto-top-up.entity';
import type {
	EscrowIdentity,
	RouterLog,
	RouterLogOf,
} from '../../types/escrow.types';

function routerLimits(
	escrow: EscrowIdentity,
	log: Pick<RouterLog, 'address'>,
	args: { payer: Address; customer: Address }
) {
	return {
		chainId: escrow.chainId,
		contractAddress: getAddress(log.address),
		payerAddress: args.payer,
		customerAddress: args.customer,
	};
}

export async function projectAutoTopUpSet(
	manager: EntityManager,
	escrow: EscrowIdentity,
	log: RouterLogOf<'AutoTopUpSet'>
): Promise<void> {
	const { amount, maxRelayFee, minInterval } = log.args;
	const key = routerLimits(escrow, log, log.args);
	const limits = {
		amountMicroUsd: amount.toString(),
		maxRelayFeeMicroUsd: maxRelayFee.toString(),
		minIntervalSeconds: minInterval,
		termsSetAt: await databaseNow(manager),
	};
	const existing = await manager.findOne(EscrowAutoTopUp, key);
	if (existing) {
		manager.assign(existing, limits);
		return;
	}
	manager.create(EscrowAutoTopUp, { ...key, ...limits });
	await manager.flush();
}

export async function projectAutoTopUpDisabled(
	manager: EntityManager,
	escrow: EscrowIdentity,
	log: RouterLogOf<'AutoTopUpDisabled'>
): Promise<void> {
	const config = await manager.findOne(
		EscrowAutoTopUp,
		routerLimits(escrow, log, log.args)
	);
	if (config) manager.remove(config);
}

export async function projectAutoTopUpExecuted(
	manager: EntityManager,
	escrow: EscrowIdentity,
	log: RouterLogOf<'AutoTopUpExecuted'>,
	blockTimestamp: Date
): Promise<void> {
	const { payer, customer } = log.args;
	const config = await manager.findOne(
		EscrowAutoTopUp,
		routerLimits(escrow, log, log.args)
	);
	if (!config) {
		throw new Error(
			`Auto top-up of ${customer} paid by ${payer} ran without being set`
		);
	}
	config.lastTopUpAt = blockTimestamp;
	config.lastTransactionHash = log.transactionHash;
}
