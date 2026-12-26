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
import { EscrowAutoSweep } from '../../entities/escrow/escrow-auto-sweep.entity';
import type {
	EscrowIdentity,
	RouterLog,
	RouterLogOf,
} from '../../types/escrow.types';

function routerSweep(
	escrow: EscrowIdentity,
	log: Pick<RouterLog, 'address'>,
	customerAddress: Address
) {
	return {
		chainId: escrow.chainId,
		contractAddress: getAddress(log.address),
		customerAddress,
	};
}

export async function projectAutoSweepSet(
	manager: EntityManager,
	escrow: EscrowIdentity,
	log: RouterLogOf<'AutoSweepSet'>
): Promise<void> {
	const { customer, reserve, minAmount, maxRelayFee } = log.args;
	const key = routerSweep(escrow, log, customer);
	const terms = {
		reserveMicroUsd: reserve.toString(),
		minAmountMicroUsd: minAmount.toString(),
		maxRelayFeeMicroUsd: maxRelayFee.toString(),
		termsSetAt: await databaseNow(manager),
	};
	const existing = await manager.findOne(EscrowAutoSweep, key);
	if (existing) {
		manager.assign(existing, terms);
		return;
	}
	manager.create(EscrowAutoSweep, { ...key, ...terms });
	await manager.flush();
}

export async function projectAutoSweepDisabled(
	manager: EntityManager,
	escrow: EscrowIdentity,
	log: RouterLogOf<'AutoSweepDisabled'>
): Promise<void> {
	const sweep = await manager.findOne(
		EscrowAutoSweep,
		routerSweep(escrow, log, log.args.customer)
	);
	if (sweep) manager.remove(sweep);
}

export async function projectSwept(
	manager: EntityManager,
	escrow: EscrowIdentity,
	log: RouterLogOf<'Swept'>,
	blockTimestamp: Date
): Promise<void> {
	const { customer } = log.args;
	const sweep = await manager.findOne(
		EscrowAutoSweep,
		routerSweep(escrow, log, customer)
	);
	if (!sweep) {
		throw new Error(`Auto sweep of ${customer} ran without being set`);
	}
	sweep.lastSweptAt = blockTimestamp;
}
