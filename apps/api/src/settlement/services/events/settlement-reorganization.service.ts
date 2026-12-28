/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Hash, PublicClient } from 'viem';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { SettlementChainCursor } from '../../entities/escrow/settlement-chain-cursor.entity';
import { SettlementEvent } from '../../entities/events/settlement-event.entity';
import type { EscrowIdentity } from '../../types/escrow.types';
import { chainTimestamp } from '../../utils/escrow/escrow-event-record.util';
import {
	configuredEscrow,
	settlementContracts,
} from '../../utils/escrow/escrow-identity.util';
import { lockEscrow } from '../../utils/escrow/escrow-lock.util';
import { undoProjection } from '../../utils/events/projection-undo.util';
import { SettlementLedgerService } from '../ledger/settlement-ledger.service';
import { OperatorTransactionService } from '../operator/operator-transaction.service';

interface ForkPoint {
	blockNumber: number;
	blockHash: Hash;
	timestamp: Date;
}

type IndexedCursor = SettlementChainCursor & {
	lastIndexedBlockHash: Hash;
	finalizedBlock: number;
};

@Injectable()
export class SettlementReorganizationService {
	private readonly logger = new Logger(SettlementReorganizationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly ledger: SettlementLedgerService,
		private readonly operatorTransactions: OperatorTransactionService
	) {}

	async follow(head: bigint): Promise<boolean> {
		const cursors = await this.indexedCursors();
		if (cursors.some(({ lastIndexedBlock }) => lastIndexedBlock > head)) {
			return false;
		}
		const replaced = await this.replacedCursors(cursors);
		if (replaced.length === 0) return true;
		const fork = await this.forkPoint(replaced);
		const events = await this.rewind(fork);
		const reopened = await this.operatorTransactions.reopenOrphaned(
			fork.timestamp
		);
		this.logger.warn(
			`The settlement chain was reorganized after block ${fork.blockNumber}: ${events} indexed events were taken back and ${reopened} relayer transactions are sent again`
		);
		return true;
	}

	private async indexedCursors(): Promise<IndexedCursor[]> {
		const cursors = await this.entityManager
			.fork()
			.find(SettlementChainCursor, this.cursorFilter());
		return cursors.filter(
			(cursor): cursor is IndexedCursor =>
				cursor.lastIndexedBlockHash !== null && cursor.finalizedBlock !== null
		);
	}

	private async replacedCursors(
		cursors: readonly IndexedCursor[]
	): Promise<IndexedCursor[]> {
		const hashes = new Map<number, Hash>();
		for (const { lastIndexedBlock } of cursors) {
			if (hashes.has(lastIndexedBlock)) continue;
			hashes.set(lastIndexedBlock, (await this.block(lastIndexedBlock)).hash);
		}
		return cursors.filter(
			({ lastIndexedBlock, lastIndexedBlockHash }) =>
				hashes.get(lastIndexedBlock) !== lastIndexedBlockHash
		);
	}

	private async forkPoint(
		replaced: readonly IndexedCursor[]
	): Promise<ForkPoint> {
		const finalizedBlock = Math.min(
			...replaced.map((cursor) => cursor.finalizedBlock)
		);
		const events = await this.entityManager.fork().find(
			SettlementEvent,
			{ ...this.revocable(), blockNumber: { $gt: finalizedBlock } },
			{
				fields: ['blockNumber', 'blockHash'],
				orderBy: { blockNumber: QueryOrder.DESC, logIndex: QueryOrder.DESC },
			}
		);
		const indexed = new Map(
			events.map(({ blockNumber, blockHash }) => [blockNumber, blockHash])
		);
		for (const [blockNumber, blockHash] of indexed) {
			const point = await this.block(blockNumber);
			if (point.hash === blockHash) return this.forkAt(point);
		}
		return this.forkAt(await this.block(finalizedBlock));
	}

	private async rewind(fork: ForkPoint): Promise<number> {
		return this.entityManager.fork().transactional(async (manager) => {
			await lockEscrow(manager, this.escrow);
			const orphaned = await manager.find(
				SettlementEvent,
				{ ...this.revocable(), blockNumber: { $gt: fork.blockNumber } },
				{
					orderBy: { blockNumber: QueryOrder.DESC, logIndex: QueryOrder.DESC },
				}
			);
			for (const event of orphaned) {
				await this.ledger.reverse(manager, event);
				for (const undo of (event.undo ?? []).toReversed()) {
					await undoProjection(manager, undo);
				}
				manager.remove(event);
			}
			const cursors = await manager.find(SettlementChainCursor, {
				...this.cursorFilter(),
				lastIndexedBlock: { $gt: fork.blockNumber },
			});
			for (const cursor of cursors) {
				manager.assign(cursor, {
					lastIndexedBlock: fork.blockNumber,
					lastIndexedBlockHash: fork.blockHash,
				});
			}
			return orphaned.length;
		});
	}

	private get escrow(): EscrowIdentity {
		return configuredEscrow(this.config);
	}

	private cursorFilter() {
		return {
			chainId: this.escrow.chainId,
			contractAddress: {
				$in: settlementContracts(this.config).map(
					({ contractAddress }) => contractAddress
				),
			},
		};
	}

	private revocable() {
		return { chainId: this.escrow.chainId, undo: { $ne: null } };
	}

	private block(blockNumber: number) {
		return this.client.getBlock({ blockNumber: BigInt(blockNumber) });
	}

	private forkAt(
		block: Awaited<ReturnType<SettlementReorganizationService['block']>>
	): ForkPoint {
		return {
			blockNumber: Number(block.number),
			blockHash: block.hash,
			timestamp: chainTimestamp(block.timestamp),
		};
	}
}
