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
import { Inject, Injectable } from '@nestjs/common';
import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import { type Address, type PublicClient, zeroAddress } from 'viem';
import { BillingRunwayService } from '../../../billing/services/billing-runway.service';
import { findCursorPage } from '../../../common/utils/pagination/cursor-page.util';
import { addSeconds, toIsoStringOrNull } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { WITHDRAWAL_REQUESTED_EVENT } from '../../constants/escrow.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import {
	type EscrowAccountDto,
	type EscrowEventPageDto,
	type ListEscrowEventsQueryDto,
	toEscrowDepositCapsDto,
	toEscrowEventDto,
	toEscrowWindowsDto,
} from '../../dto/escrow.dto';
import { EscrowAccount } from '../../entities/escrow-account.entity';
import { EscrowEvent } from '../../entities/escrow-event.entity';
import { SettlementChainCursor } from '../../entities/settlement-chain-cursor.entity';
import type { SettlementParty } from '../../enums/settlement-party.enum';
import { escrowUnfrozenClock } from '../../queries/escrow-unfrozen-time.query';
import { teamWalletAddress } from '../../queries/team-wallet-owners.query';
import {
	accountBlocked,
	activeBlockedAt,
} from '../../utils/escrow/account-block.util';
import {
	type DepositRoomReading,
	depositLimitOf,
} from '../../utils/escrow/deposit-limit.util';
import { secondsUntil } from '../../utils/escrow/escrow-amount.util';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { partyFilter } from '../../utils/settlement-party.util';
import { AutoSweepService } from '../auto-sweep/auto-sweep.service';
import { EscrowTermsService } from '../chain/escrow-terms.service';
import { ChainClockService } from './chain-clock.service';

const ZERO = '0';

type BlockWindow = Pick<EscrowAccountDto, 'blockedAt' | 'blockedUntil'>;

function blockWindow(account: EscrowAccount | null, now: Date): BlockWindow {
	return {
		blockedAt: toIsoStringOrNull(activeBlockedAt(account, now)),
		blockedUntil: accountBlocked(account, now)
			? toIsoStringOrNull(account?.blockedUntil)
			: null,
	};
}

@Injectable()
export class EscrowAccountService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly escrowTerms: EscrowTermsService,
		private readonly runway: BillingRunwayService,
		private readonly chainClock: ChainClockService,
		private readonly autoSweeps: AutoSweepService
	) {}

	async account(organizationId: string): Promise<EscrowAccountDto> {
		const manager = this.entityManager.fork();
		const escrow = configuredEscrow(this.config);
		const address = await teamWalletAddress(manager, escrow, organizationId);
		const now = await this.chainClock.now();
		const [
			account,
			cursor,
			runway,
			clock,
			depositRoom,
			latestRequest,
			autoSweep,
		] = await Promise.all([
			address ? manager.findOne(EscrowAccount, { ...escrow, address }) : null,
			manager.findOne(SettlementChainCursor, escrow),
			this.runway.runway(this.entityManager.fork(), organizationId),
			escrowUnfrozenClock(this.entityManager.fork(), escrow, now),
			this.depositRoom(address ?? zeroAddress),
			address
				? this.entityManager.fork().findOne(
						EscrowEvent,
						{
							...escrow,
							kind: WITHDRAWAL_REQUESTED_EVENT,
							customerAddress: address,
						},
						{
							orderBy: {
								blockNumber: QueryOrder.DESC,
								logIndex: QueryOrder.DESC,
							},
							fields: ['blockTimestamp'],
						}
					)
				: null,
			this.autoSweeps.state(organizationId, address),
		]);
		const withdrawalPending =
			runway.funding.pendingWithdrawalMicroUsd.isPositive();
		const withdrawalUnlockAt = account?.withdrawalUnlockAt ?? null;
		const unlocksInSeconds = secondsUntil(
			withdrawalUnlockAt,
			clock.unfrozenSeconds
		);
		const unlockClockPaused = clock.frozen || accountBlocked(account, now);
		return {
			chainId: escrow.chainId,
			escrowAddress: escrow.contractAddress,
			usdcAddress: this.config.get('settlement.usdcAddress'),
			teamWalletAddress: address,
			freeMicroUsd: runway.funding.freeMicroUsd.toString(),
			pendingMicroUsd: runway.funding.pendingWithdrawalMicroUsd.toString(),
			withdrawalUnlockAt: toIsoStringOrNull(withdrawalUnlockAt),
			withdrawalUnlocksInSeconds: unlocksInSeconds,
			withdrawalRequestedAt: withdrawalPending
				? toIsoStringOrNull(latestRequest?.blockTimestamp)
				: null,
			withdrawalAvailableAt:
				withdrawalPending && unlocksInSeconds !== null && !unlockClockPaused
					? addSeconds(now, unlocksInSeconds).toISOString()
					: null,
			withdrawalCancellable: withdrawalPending,
			outstandingMicroUsd: runway.funding.outstandingMicroUsd.toString(),
			availableMicroUsd: runway.funding.spendableMicroUsd.toString(),
			burnMicroUsdPerHour: runway.burnMicroUsdPerHour.toString(),
			runwaySeconds: runway.runwaySeconds?.toString() ?? null,
			frozenMicroUsd: account?.frozenMicroUsd ?? ZERO,
			sanctionsHeldMicroUsd: runway.funding.sanctionsHeldMicroUsd.toString(),
			...blockWindow(account, now),
			depositRoomMicroUsd: depositRoom.room.toString(),
			depositLimit: depositLimitOf(depositRoom),
			depositCaps: toEscrowDepositCapsDto(depositRoom.caps),
			autoSweep,
			windows: toEscrowWindowsDto(this.escrowTerms.windows),
			indexedThroughBlock: cursor?.lastIndexedBlock ?? null,
		};
	}

	private async depositRoom(address: Address): Promise<DepositRoomReading> {
		const escrow = {
			address: this.config.get('settlement.escrowAddress'),
			abi: snapflowEscrowAbi,
		} as const;
		const [[room, totalHeld, available, frozen], governed] = await Promise.all([
			this.client.multicall({
				allowFailure: false,
				deployless: this.client.chain?.contracts?.multicall3 === undefined,
				contracts: [
					{ ...escrow, functionName: 'maxDepositOf', args: [address] },
					{ ...escrow, functionName: 'totalHeld' },
					{ ...escrow, functionName: 'availableOf', args: [address] },
					{ ...escrow, functionName: 'frozenBalanceOf', args: [address] },
				],
			}),
			this.escrowTerms.governed(),
		]);
		return {
			room,
			caps: governed.depositCaps,
			totalHeld,
			teamHeld: available + frozen,
		};
	}

	async events(
		organizationId: string,
		parties: readonly SettlementParty[],
		query: ListEscrowEventsQueryDto
	): Promise<EscrowEventPageDto> {
		const page = await findCursorPage(this.entityManager.fork(), EscrowEvent, {
			where: {
				...configuredEscrow(this.config),
				...partyFilter(organizationId, parties),
				...(query.kind ? { kind: { $in: query.kind } } : {}),
			},
			orderBy: { blockNumber: QueryOrder.DESC, logIndex: QueryOrder.DESC },
			cursor: query.cursor,
			limit: query.limit,
		});
		return {
			items: page.items.map((event) => toEscrowEventDto(event, organizationId)),
			nextCursor: page.nextCursor,
		};
	}
}
