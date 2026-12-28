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
import { getAddress, type Hash, isAddressEqual } from 'viem';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { PAYER_EVENT_KINDS } from '../../constants/escrow.constants';
import { SettlementChainCursor } from '../../entities/escrow/settlement-chain-cursor.entity';
import { SettlementEvent } from '../../entities/events/settlement-event.entity';
import { SanctionsCaseSide } from '../../enums/sanctions/sanctions-case-side.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import { hostKeyOwners } from '../../queries/host-keys.query';
import { teamWalletOrganizations } from '../../queries/wallets/team-wallet-owners.query';
import type {
	EscrowIdentity,
	ProjectedSettlementEvent,
	SettlementContractIdentity,
	SettlementLog,
} from '../../types/escrow.types';
import type { BlockRange } from '../../utils/escrow/block-range.util';
import { settlementEventRecord } from '../../utils/escrow/escrow-event-record.util';
import { lockEscrow } from '../../utils/escrow/escrow-lock.util';
import {
	AWAITING_POSTING,
	movesLedger,
	type SettlementBlockBounds,
} from '../../utils/events/settlement-event-posting.util';
import { SettlementLedgerService } from '../ledger/settlement-ledger.service';
import { SanctionsSubjectService } from '../sanctions/sanctions-subject.service';
import { ProjectionJournalService } from './projection-journal.service';
import { SettlementProjectionService } from './settlement-projection.service';

export interface SettlementContractPage {
	contract: SettlementContractIdentity;
	fromBlock: bigint;
}

export interface SettlementBatch {
	escrow: EscrowIdentity;
	range: BlockRange;
	rangeHash: Hash;
	pages: readonly SettlementContractPage[];
	logs: readonly SettlementLog[];
	blockTimestamps: ReadonlyMap<bigint, Date>;
	bounds: SettlementBlockBounds;
}

type IngestedSettlementRecord = ReturnType<typeof settlementEventRecord> &
	ProjectedSettlementEvent &
	Pick<SettlementEvent, 'blockTimestamp' | 'undo'>;

function logKey(
	log: Pick<SettlementEvent, 'transactionHash' | 'logIndex'>
): string {
	return `${log.transactionHash}:${log.logIndex}`;
}

@Injectable()
export class SettlementIngestionService {
	constructor(
		private readonly projections: SettlementProjectionService,
		private readonly journal: ProjectionJournalService,
		private readonly ledger: SettlementLedgerService,
		private readonly subjects: SanctionsSubjectService,
		private readonly config: TypedConfigService
	) {}

	async ingest(manager: EntityManager, batch: SettlementBatch): Promise<void> {
		const { escrow, logs, blockTimestamps, bounds } = batch;
		await lockEscrow(manager, escrow);
		await this.advanceCursors(manager, batch);
		const known = await this.storedLogKeys(manager, escrow.chainId, logs);
		const records: IngestedSettlementRecord[] = [];
		for (const settlementLog of logs) {
			const { log } = settlementLog;
			if (known.has(logKey(log))) continue;
			const blockTimestamp = blockTimestamps.get(log.blockNumber);
			if (blockTimestamp === undefined) {
				throw new Error(`Block ${log.blockNumber} has no timestamp`);
			}
			const { result: projection, undo } = await this.journal.record(
				manager,
				() => this.projections.apply(manager, settlementLog, blockTimestamp)
			);
			records.push({
				...settlementEventRecord(settlementLog),
				...projection,
				blockTimestamp,
				undo: Number(log.blockNumber) > bounds.finalizedBlock ? undo : null,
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
		const events = records.map((record) => {
			const event = manager.create(SettlementEvent, {
				chainId: escrow.chainId,
				...record,
				customerOrganizationId: record.customerAddress
					? (customers.get(record.customerAddress) ?? null)
					: null,
				hostOrganizationId: record.hostAddress
					? (hosts.get(record.hostAddress) ?? null)
					: null,
				processedAt: null,
			});
			if (!movesLedger(event)) event.processedAt = indexedAt;
			return event;
		});
		await this.ledger.postSettled(manager, escrow.chainId, bounds);
		await this.ledger.postAttributed(manager, events, bounds);
		await this.screenPayers(manager, events);
	}

	async postSettled(
		manager: EntityManager,
		escrow: EscrowIdentity,
		bounds: SettlementBlockBounds
	): Promise<void> {
		await lockEscrow(manager, escrow);
		await this.ledger.postSettled(manager, escrow.chainId, bounds);
		await manager.nativeUpdate(
			SettlementEvent,
			{
				chainId: escrow.chainId,
				undo: { $ne: null },
				blockNumber: { $lte: bounds.finalizedBlock },
			},
			{ undo: null }
		);
	}

	async awaitsFinality(manager: EntityManager): Promise<boolean> {
		const waiting = await manager.findOne(
			SettlementEvent,
			{
				chainId: this.config.get('settlement.chainId'),
				$or: [{ undo: { $ne: null } }, AWAITING_POSTING],
			},
			{ fields: ['transactionHash'] }
		);
		return waiting !== null;
	}

	private async screenPayers(
		manager: EntityManager,
		events: readonly SettlementEvent[]
	): Promise<void> {
		const router = this.config.get('settlement.depositRouterAddress');
		const payers = new Map(
			events.flatMap((event) =>
				event.customerOrganizationId !== null &&
				PAYER_EVENT_KINDS.includes(event.kind) &&
				event.args.payer !== undefined &&
				!isAddressEqual(getAddress(event.args.payer), router)
					? [
							[
								`${event.customerOrganizationId}:${event.args.payer.toLowerCase()}`,
								{
									organizationId: event.customerOrganizationId,
									address: getAddress(event.args.payer),
								},
							] as const,
						]
					: []
			)
		);
		for (const { organizationId, address } of payers.values()) {
			await this.subjects.observeIn(manager, {
				kind: SanctionsSubjectKind.PAYER,
				reference: address.toLowerCase(),
				organizationId,
				side: SanctionsCaseSide.CUSTOMER,
				address,
			});
		}
	}

	private async advanceCursors(
		manager: EntityManager,
		{ range, rangeHash, pages, bounds }: SettlementBatch
	): Promise<void> {
		const lastIndexedBlock = Number(range.toBlock);
		const position = {
			lastIndexedBlock,
			lastIndexedBlockHash: rangeHash,
			finalizedBlock: Math.min(lastIndexedBlock, bounds.finalizedBlock),
		};
		for (const { contract, fromBlock } of pages) {
			const identity = {
				chainId: contract.chainId,
				contractAddress: contract.contractAddress,
			};
			const cursor = await manager.findOne(SettlementChainCursor, identity, {
				lockMode: LockMode.PESSIMISTIC_WRITE,
			});
			const expectedFrom = cursor
				? BigInt(cursor.lastIndexedBlock) + 1n
				: contract.deploymentBlock;
			if (fromBlock !== expectedFrom) {
				throw new Error(
					`The ${contract.contract} cursor expects block ${expectedFrom}, not ${fromBlock}`
				);
			}
			if (cursor) {
				manager.assign(cursor, position);
			} else {
				manager.create(SettlementChainCursor, {
					...identity,
					...position,
				});
			}
		}
	}

	private async storedLogKeys(
		manager: EntityManager,
		chainId: number,
		logs: readonly SettlementLog[]
	): Promise<Set<string>> {
		if (logs.length === 0) return new Set();
		const stored = await manager.find(
			SettlementEvent,
			{
				chainId,
				transactionHash: {
					$in: [...new Set(logs.map(({ log }) => log.transactionHash))],
				},
			},
			{ fields: ['transactionHash', 'logIndex'] }
		);
		return new Set(stored.map(logKey));
	}
}
