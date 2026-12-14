/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MAX_BATCH_SIZE } from '@snapflow/contracts/escrow';
import type { Address } from 'viem';
import { chunks } from '../../../../common/utils/array-chunks.util';
import { isChainUnreachable } from '../../../../common/utils/error/chain-unreachable.util';
import { errorMessage } from '../../../../common/utils/error/error.util';
import { addSeconds } from '../../../../common/utils/time.util';
import { TypedConfigService } from '../../../../config/services/typed-config.service';
import { RedisLockProvider } from '../../../../infra/redis/providers/redis-lock.provider';
import { DEADLINE_CLAIMS } from '../../../constants/host-settlement.constants';
import { SettlementAlertKind } from '../../../constants/settlement-alert.constants';
import { SettlementTransactionKind } from '../../../enums/settlement-transaction-kind.enum';
import { hostClaimsDueBy } from '../../../queries/claim-deadline.query';
import { settlementClaims } from '../../../queries/settlement-claims.query';
import { SettlementAlertService } from '../../../services/alerts/settlement-alert.service';
import { ChainClockService } from '../../../services/escrow/chain-clock.service';
import {
	type ClaimRoom,
	HostSettlementChainService,
} from '../../../services/settlements/host-settlement-chain.service';
import type { HostSettlementItem } from '../../../types/host-settlement.types';
import type { ClaimBatchCall } from '../../../types/operator-transaction.types';
import {
	contractRevertReason,
	isDefinitiveRevert,
} from '../../../utils/chain-error.util';
import { configuredEscrow } from '../../../utils/escrow/escrow-identity.util';
import { EscrowWriterService } from '../escrow/escrow-writer.service';
import { OperatorTransactionService } from '../operator/operator-transaction.service';

function claimRoomKey(customer: Address, host: Address): string {
	return `${customer}:${host}`.toLowerCase();
}

@Injectable()
export class DeadlineClaimService {
	private readonly logger = new Logger(DeadlineClaimService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly chainClock: ChainClockService,
		private readonly writer: EscrowWriterService,
		private readonly transactions: OperatorTransactionService,
		private readonly alerts: SettlementAlertService,
		private readonly chain: HostSettlementChainService
	) {}

	async claimDue(): Promise<void> {
		const due = await this.locks.claim(
			DEADLINE_CLAIMS.CLAIM_KEY,
			DEADLINE_CLAIMS.INTERVAL_SECONDS
		);
		if (!due) return;
		try {
			await this.claim();
		} catch (error) {
			await this.locks.releaseClaim(DEADLINE_CLAIMS.CLAIM_KEY);
			await this.alerts.raise(
				isChainUnreachable(error)
					? SettlementAlertKind.CHAIN_UNREACHABLE
					: SettlementAlertKind.DEADLINE_CLAIM_FAILED,
				`Claiming host channels before their deadline failed; retrying on the next run: ${errorMessage(error)}`
			);
			throw error;
		}
	}

	private async claim(): Promise<void> {
		const manager = this.entityManager.fork();
		const cutoff = addSeconds(
			await this.chainClock.now(),
			DEADLINE_CLAIMS.NOTICE_SECONDS
		);
		const claiming = await this.transactions.claimingChannels(manager);
		const due = (
			await hostClaimsDueBy(manager, configuredEscrow(this.config), cutoff)
		).filter(({ paymentChannelId }) => !claiming.has(paymentChannelId));
		const claims = await this.withClaimRoom(manager, due, cutoff);
		for (const batch of chunks(claims, MAX_BATCH_SIZE)) {
			await this.claimBatch(manager, batch, cutoff);
		}
	}

	private async withClaimRoom(
		manager: EntityManager,
		due: readonly HostSettlementItem[],
		cutoff: Date
	): Promise<HostSettlementItem[]> {
		const items = await settlementClaims(manager, due);
		const pairs = new Map(
			items.map(({ voucher: { customer, host } }) => [
				claimRoomKey(customer, host),
				{ customer, host },
			])
		);
		const found = await this.chain.claimRoomMany([...pairs.values()]);
		const rooms = new Map<string, ClaimRoom>(
			[...pairs.keys()].map((key, index) => [key, found[index]])
		);
		const claimable: HostSettlementItem[] = [];
		let limited = 0;
		for (const [index, claim] of due.entries()) {
			const { customer, host } = items[index].voucher;
			const room = rooms.get(claimRoomKey(customer, host));
			if (room === undefined || room.room === 0n) {
				limited += 1;
				continue;
			}
			claimable.push(claim);
		}
		await this.alertLimited(limited, rooms, cutoff);
		return claimable;
	}

	private async alertLimited(
		limited: number,
		rooms: ReadonlyMap<string, ClaimRoom>,
		cutoff: Date
	): Promise<void> {
		if (limited === 0) return;
		await this.alerts.raise(
			SettlementAlertKind.DEADLINE_CLAIM_LIMITED,
			`The escrow's hourly claim limits leave no room for ${limited} host channels whose deadline comes before ${cutoff.toISOString()}; they are claimed in the next hour unless the admin Safe raises the limits`
		);
		if ([...rooms.values()].some(({ globalRoom }) => globalRoom === 0n)) {
			await this.alerts.raise(
				SettlementAlertKind.CLAIM_LIMIT_SATURATED,
				"The escrow's global hourly claim limit is used up; claims to every host wait for the next hour. Look for a customer filling it and block them, or raise the limit from the admin Safe"
			);
		}
	}

	private async claimBatch(
		manager: EntityManager,
		batch: readonly HostSettlementItem[],
		cutoff: Date
	): Promise<void> {
		const items = await settlementClaims(manager, batch);
		let simulated: ClaimBatchCall;
		try {
			simulated = await this.writer.claimBatch(items);
		} catch (error) {
			if (!isDefinitiveRevert(error)) throw error;
			await this.alerts.raise(
				SettlementAlertKind.DEADLINE_CLAIM_FAILED,
				`Claiming ${batch.length} host channels whose deadline comes before ${cutoff.toISOString()} failed; retrying on the next run: ${contractRevertReason(error)}`,
				batch[0]?.paymentChannelId
			);
			return;
		}
		if (simulated.paid === 0n) {
			await this.alerts.raise(
				SettlementAlertKind.DEADLINE_CLAIM_UNPAID,
				`The escrow would pay nothing for ${batch.length} host channels whose deadline comes before ${cutoff.toISOString()}; their customers' balance or signers no longer cover them`
			);
			return;
		}
		await this.transactions.send(
			SettlementTransactionKind.CLAIM_BATCH,
			simulated.call,
			{ claims: batch }
		);
		this.logger.log(
			`Claimed ${batch.length} host channels into their hosts' escrow balance before their deadline, ${simulated.paid} micro-USD`
		);
	}
}
