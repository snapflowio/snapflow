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
import { FundingStateService } from '../../../billing/services/funding-state.service';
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
} from '../../dto/escrow/escrow.dto';
import { EscrowAccount } from '../../entities/escrow/escrow-account.entity';
import { SettlementChainCursor } from '../../entities/escrow/settlement-chain-cursor.entity';
import { SettlementEvent } from '../../entities/events/settlement-event.entity';
import type { SettlementParty } from '../../enums/settlement-party.enum';
import { escrowUnfrozenClock } from '../../queries/escrow/escrow-unfrozen-time.query';
import { teamWalletAddress } from '../../queries/wallets/team-wallet-owners.query';
import {
	type DepositRoomReading,
	depositLimitOf,
} from '../../utils/escrow/deposit-limit.util';
import { microUsd, secondsUntil } from '../../utils/escrow/escrow-amount.util';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { partyFilter } from '../../utils/settlement-party.util';
import { AutoSweepService } from '../auto-sweep/auto-sweep.service';
import { SettlementTermsService } from '../chain/settlement-terms.service';
import { ChainClockService } from './chain-clock.service';

function suspensionOf(
	account: EscrowAccount | null,
	now: Date
): EscrowAccountDto['suspension'] {
	if (
		!account?.suspensionEndsAt ||
		!account.suspensionReason ||
		account.suspensionEndsAt <= now
	) {
		return null;
	}
	return {
		endsAt: account.suspensionEndsAt.toISOString(),
		reason: account.suspensionReason,
	};
}

@Injectable()
export class EscrowAccountService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly terms: SettlementTermsService,
		private readonly fundingStates: FundingStateService,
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
			state,
			clock,
			depositRoom,
			latestRequest,
			autoSweep,
		] = await Promise.all([
			address ? manager.findOne(EscrowAccount, { ...escrow, address }) : null,
			manager.findOne(SettlementChainCursor, escrow),
			this.fundingStates.of(this.entityManager.fork(), organizationId),
			escrowUnfrozenClock(this.entityManager.fork(), escrow, now),
			this.depositRoom(address ?? zeroAddress, this.entityManager.fork()),
			address
				? this.entityManager.fork().findOne(
						SettlementEvent,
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
			state.escrow.pendingWithdrawalMicroUsd.isPositive();
		const withdrawalUnlockAt = account?.withdrawalUnlockAt ?? null;
		const unlocksInSeconds = secondsUntil(
			withdrawalUnlockAt,
			clock.unfrozenSeconds
		);
		const suspension = suspensionOf(account, now);
		const unlockClockPaused = clock.frozen || suspension !== null;
		return {
			chainId: escrow.chainId,
			escrowAddress: escrow.contractAddress,
			usdcAddress: this.config.get('settlement.usdcAddress'),
			teamWalletAddress: address,
			freeMicroUsd: state.escrow.freeMicroUsd.toString(),
			pendingMicroUsd: state.escrow.pendingWithdrawalMicroUsd.toString(),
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
			outstandingMicroUsd: state.escrow.outstandingMicroUsd.toString(),
			creditMicroUsd: state.escrow.creditMicroUsd.toString(),
			availableMicroUsd: state.escrow.spendableMicroUsd.toString(),
			diskReserveMicroUsd: state.diskReserveMicroUsd.toString(),
			owedMicroUsd: state.owedMicroUsd.toString(),
			burnMicroUsdPerHour: state.burnMicroUsdPerHour.toString(),
			runwaySeconds: state.runwaySeconds?.toString() ?? null,
			suspension,
			suspensionUsed: account?.suspensionUsed ?? false,
			depositsDenied: account?.depositDeniedAt != null,
			depositRoomMicroUsd: depositRoom.room.toString(),
			depositLimit: depositLimitOf(depositRoom),
			depositCaps: toEscrowDepositCapsDto(depositRoom.caps),
			autoSweep,
			windows: toEscrowWindowsDto(this.terms.windows),
			indexedThroughBlock: cursor?.lastIndexedBlock ?? null,
		};
	}

	private async depositRoom(
		address: Address,
		manager: EntityManager
	): Promise<DepositRoomReading> {
		const escrow = {
			address: this.config.get('settlement.escrowAddress'),
			abi: snapflowEscrowAbi,
		} as const;
		const [[room, totalHeld], governed, account] = await Promise.all([
			this.client.multicall({
				allowFailure: false,
				deployless: this.client.chain?.contracts?.multicall3 === undefined,
				contracts: [
					{ ...escrow, functionName: 'maxDepositOf', args: [address] },
					{ ...escrow, functionName: 'totalHeld' },
				],
			}),
			this.terms.governed(),
			manager.findOne(
				EscrowAccount,
				{ ...configuredEscrow(this.config), address },
				{ fields: ['freeMicroUsd', 'pendingMicroUsd'] }
			),
		]);
		return {
			room,
			caps: governed.depositCaps,
			totalHeld,
			teamHeld: account
				? microUsd(account.freeMicroUsd) + microUsd(account.pendingMicroUsd)
				: 0n,
		};
	}

	async events(
		organizationId: string,
		parties: readonly SettlementParty[],
		query: ListEscrowEventsQueryDto
	): Promise<EscrowEventPageDto> {
		const page = await findCursorPage(
			this.entityManager.fork(),
			SettlementEvent,
			{
				where: {
					...configuredEscrow(this.config),
					...partyFilter(organizationId, parties),
					...(query.kind ? { kind: { $in: query.kind } } : {}),
				},
				orderBy: { blockNumber: QueryOrder.DESC, logIndex: QueryOrder.DESC },
				cursor: query.cursor,
				limit: query.limit,
			}
		);
		return {
			items: page.items.map((event) => toEscrowEventDto(event, organizationId)),
			nextCursor: page.nextCursor,
		};
	}
}
