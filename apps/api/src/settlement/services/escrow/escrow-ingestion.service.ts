/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { getAddress } from 'viem';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	AUTO_TOP_UP_SET_EVENT,
	PAYER_EVENT_KINDS,
} from '../../constants/escrow.constants';
import { SanctionsPendingAlertKind } from '../../constants/sanctions.constants';
import { EscrowEvent } from '../../entities/escrow-event.entity';
import { SettlementChainCursor } from '../../entities/settlement-chain-cursor.entity';
import { SanctionedWalletRole } from '../../enums/sanctioned-wallet-role.enum';
import { hostKeyOwners } from '../../queries/host-keys.query';
import { holdDepositsFromPayers } from '../../queries/sanctions-hold.query';
import { sanctionedAmong } from '../../queries/sanctions-screening.query';
import { teamWalletOrganizations } from '../../queries/team-wallet-owners.query';
import type {
	EscrowIdentity,
	EscrowLog,
	ProjectedEscrowEvent,
} from '../../types/escrow.types';
import type { SanctionedWallet } from '../../types/sanctions.types';
import type { BlockRange } from '../../utils/escrow/block-range.util';
import type { EscrowBlockBounds } from '../../utils/escrow/escrow-event-posting.util';
import { escrowEventRecord } from '../../utils/escrow/escrow-event-record.util';
import { lockEscrow } from '../../utils/escrow/escrow-lock.util';
import { queueSanctionsAlerts } from '../../utils/sanctions/sanctions-pending-alert.util';
import { EscrowLedgerService } from './escrow-ledger.service';
import { EscrowProjectionService } from './escrow-projection.service';

type IngestedEscrowRecord = ReturnType<typeof escrowEventRecord> &
	ProjectedEscrowEvent &
	Pick<EscrowEvent, 'blockTimestamp'>;

function logKey(
	log: Pick<EscrowEvent, 'transactionHash' | 'logIndex'>
): string {
	return `${log.transactionHash}:${log.logIndex}`;
}

@Injectable()
export class EscrowIngestionService {
	constructor(
		private readonly config: TypedConfigService,
		private readonly projections: EscrowProjectionService,
		private readonly ledger: EscrowLedgerService
	) {}

	async ingest(
		manager: EntityManager,
		escrow: EscrowIdentity,
		range: BlockRange,
		logs: readonly EscrowLog[],
		blockTimestamps: ReadonlyMap<bigint, Date>,
		bounds: EscrowBlockBounds
	): Promise<void> {
		await lockEscrow(manager, escrow);
		await this.advanceCursor(manager, escrow, range);
		const known = await this.storedLogKeys(manager, escrow, logs);
		const records: IngestedEscrowRecord[] = [];
		for (const log of logs) {
			if (known.has(logKey(log))) continue;
			const blockTimestamp = blockTimestamps.get(log.blockNumber);
			if (blockTimestamp === undefined) {
				throw new Error(`Block ${log.blockNumber} has no timestamp`);
			}
			const projection = await this.projections.apply(
				manager,
				escrow,
				log,
				blockTimestamp
			);
			records.push({
				...escrowEventRecord(log),
				...projection,
				blockTimestamp,
			});
		}
		const customers = await teamWalletOrganizations(
			manager,
			escrow,
			records.flatMap(({ customerAddress }) =>
				customerAddress ? [customerAddress] : []
			)
		);
		const hosts = await hostKeyOwners(
			manager,
			records.flatMap(({ hostAddress }) => (hostAddress ? [hostAddress] : []))
		);
		const indexedAt = await databaseNow(manager);
		const events = records.map((record) =>
			manager.create(EscrowEvent, {
				...escrow,
				...record,
				customerOrganizationId: record.customerAddress
					? (customers.get(record.customerAddress) ?? null)
					: null,
				hostOrganizationId: record.hostAddress
					? (hosts.get(record.hostAddress) ?? null)
					: null,
				processedAt: record.movements.length > 0 ? null : indexedAt,
			})
		);
		await this.ledger.postSettled(manager, escrow, bounds);
		await this.ledger.postAttributed(manager, events, bounds);
		await this.screenPayers(manager, escrow, events);
	}

	private async screenPayers(
		manager: EntityManager,
		escrow: EscrowIdentity,
		events: readonly EscrowEvent[]
	): Promise<void> {
		const paid = events.flatMap((event): SanctionedWallet[] =>
			event.customerOrganizationId !== null &&
			PAYER_EVENT_KINDS.includes(event.kind)
				? [
						{
							organizationId: event.customerOrganizationId,
							role:
								event.kind === AUTO_TOP_UP_SET_EVENT
									? SanctionedWalletRole.AUTO_TOP_UP_PAYER
									: SanctionedWalletRole.DEPOSIT_PAYER,
							address: getAddress(event.args.payer),
						},
					]
				: []
		);
		const sanctioned = await sanctionedAmong(
			manager,
			paid.map(({ address }) => address)
		);
		const matched = new Map(
			paid
				.filter(({ address }) => sanctioned.has(address.toLowerCase()))
				.map((wallet) => [
					`${wallet.organizationId}:${wallet.role}:${wallet.address}`,
					wallet,
				])
		);
		queueSanctionsAlerts(manager, SanctionsPendingAlertKind.MATCH, [
			...matched.values(),
		]);
		if (sanctioned.size === 0) return;
		await manager.flush();
		await holdDepositsFromPayers(manager, escrow, [...sanctioned]);
	}

	async postSettled(
		manager: EntityManager,
		escrow: EscrowIdentity,
		bounds: EscrowBlockBounds
	): Promise<void> {
		await lockEscrow(manager, escrow);
		await this.ledger.postSettled(manager, escrow, bounds);
	}

	private async advanceCursor(
		manager: EntityManager,
		escrow: EscrowIdentity,
		range: BlockRange
	): Promise<void> {
		const cursor = await manager.findOne(SettlementChainCursor, escrow, {
			lockMode: LockMode.PESSIMISTIC_WRITE,
		});
		const expectedFrom = cursor
			? BigInt(cursor.lastIndexedBlock) + 1n
			: BigInt(this.config.get('settlement.escrowDeploymentBlock'));
		if (range.fromBlock !== expectedFrom) {
			throw new Error(
				`Escrow cursor expects block ${expectedFrom}, not ${range.fromBlock}`
			);
		}
		const lastIndexedBlock = Number(range.toBlock);
		if (cursor) {
			cursor.lastIndexedBlock = lastIndexedBlock;
			return;
		}
		manager.create(SettlementChainCursor, { ...escrow, lastIndexedBlock });
	}

	private async storedLogKeys(
		manager: EntityManager,
		escrow: EscrowIdentity,
		logs: readonly EscrowLog[]
	): Promise<Set<string>> {
		if (logs.length === 0) return new Set();
		const stored = await manager.find(
			EscrowEvent,
			{
				chainId: escrow.chainId,
				transactionHash: {
					$in: [...new Set(logs.map((log) => log.transactionHash))],
				},
			},
			{ fields: ['transactionHash', 'logIndex'] }
		);
		return new Set(stored.map(logKey));
	}
}
