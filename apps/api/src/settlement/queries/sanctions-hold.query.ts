/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address, Hash } from 'viem';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { HELD_DEPOSIT_EVENT_KINDS } from '../constants/escrow.constants';
import type { EscrowIdentity } from '../types/escrow.types';

export async function holdDepositsFromPayers(
	manager: EntityManager,
	escrow: EscrowIdentity,
	payers: readonly string[]
): Promise<void> {
	if (payers.length === 0) return;
	await manager.execute(
		`INSERT INTO sanctions_hold ("escrowEventId", "chainId", "contractAddress",
			"organizationId", "customerAddress", "payerAddress", "amountMicroUsd")
		SELECT event.id, event."chainId", event."contractAddress",
			event."customerOrganizationId", event."customerAddress",
			event.args->>'payer', (event.args->>'amount')::numeric
		FROM escrow_event event
		WHERE event."chainId" = ? AND event."contractAddress" = ?
		  AND event.kind = ANY(ARRAY[?]::varchar[])
		  AND event."customerOrganizationId" IS NOT NULL
		  AND event."customerAddress" IS NOT NULL
		  AND lower(event.args->>'payer') = ANY(ARRAY[?]::varchar[])
		  AND lower(event.args->>'payer') <> lower(event."customerAddress")
		  AND (event.args->>'amount')::numeric > 0
		ON CONFLICT ("escrowEventId") DO NOTHING`,
		[
			escrow.chainId,
			escrow.contractAddress,
			HELD_DEPOSIT_EVENT_KINDS,
			[...new Set(payers.map((payer) => payer.toLowerCase()))],
		]
	);
}

export interface ActiveSanctionsHold {
	id: string;
	organizationId: string;
	organizationName: string;
	customerAddress: Address;
	payerAddress: Address;
	amountMicroUsd: string;
	transactionHash: Hash;
	createdAt: Date;
}

export async function sanctionsHeldMicroUsd(
	manager: EntityManager,
	escrow: EscrowIdentity,
	customerAddress: Address
): Promise<MicroUsd> {
	const [row] = await manager.execute<{ held: string }[]>(
		`SELECT COALESCE(SUM(hold."amountMicroUsd"), 0)::text AS held
		FROM sanctions_hold hold
		WHERE hold."chainId" = ? AND hold."contractAddress" = ?
		  AND hold."customerAddress" = ? AND hold."releasedAt" IS NULL`,
		[escrow.chainId, escrow.contractAddress, customerAddress]
	);
	return row ? MicroUsd.parse(row.held) : MicroUsd.ZERO;
}

export function activeSanctionsHolds(
	manager: EntityManager,
	escrow: EscrowIdentity
): Promise<ActiveSanctionsHold[]> {
	return manager.execute<ActiveSanctionsHold[]>(
		`SELECT hold.id, hold."organizationId", organization.name AS "organizationName",
			hold."customerAddress", hold."payerAddress",
			hold."amountMicroUsd"::text AS "amountMicroUsd",
			event."transactionHash", hold."createdAt"
		FROM sanctions_hold hold
		JOIN escrow_event event ON event.id = hold."escrowEventId"
		JOIN organization ON organization.id = hold."organizationId"
		WHERE hold."chainId" = ? AND hold."contractAddress" = ?
		  AND hold."releasedAt" IS NULL
		ORDER BY hold."createdAt" DESC, hold.id`,
		[escrow.chainId, escrow.contractAddress]
	);
}
