/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable } from '@nestjs/common';
import {
	MAX_POSTINGS_PER_CALL,
	POSTING_LIMIT_WINDOW,
	snapflowSupplierPayoutsAbi,
} from '@snapflow/contracts/payouts';
import {
	type Address,
	encodeAbiParameters,
	encodeFunctionData,
	type Hex,
	keccak256,
	type PublicClient,
} from 'viem';
import { errorMessage } from '../../../common/utils/error/error.util';
import { maxBigInt, minBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { EARNINGS_POSTING } from '../../constants/earnings.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { CollectionRun } from '../../entities/collection/collection-run.entity';
import { EarningsPosting } from '../../entities/earnings/earnings-posting.entity';
import { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { PostingHeldReason } from '../../enums/channels/posting-held-reason.enum';
import { CollectionRunStatus } from '../../enums/collection/collection-run-status.enum';
import { EarningsPostingStatus } from '../../enums/earnings/earnings-posting-status.enum';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import {
	anyPostingInFlight,
	lockEarningsPlan,
} from '../../queries/earnings/earnings-plan-lock.query';
import {
	holdOrganizationCharges,
	holdUnpinnedHostCharges,
	openHostOffsets,
	type PostableChargeRow,
	type PostableHostRow,
	postableCharges,
	postableHosts,
	storeChargeHolds,
} from '../../queries/earnings/postable-charges.query';
import { organizationsWithOpenSanctionsCase } from '../../queries/sanctions/open-sanctions-case.query';
import type { PlannedPostingItem } from '../../types/earnings.types';
import {
	chunkItems,
	planEarnings,
} from '../../utils/earnings/earnings-allocation.util';
import { chainSeconds } from '../../utils/escrow/escrow-amount.util';
import {
	configuredEscrow,
	configuredPayouts,
} from '../../utils/escrow/escrow-identity.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { ChainClockService } from '../escrow/chain-clock.service';
import { OperatorTransactionService } from '../operator/operator-transaction.service';
import { HostTaxStatusService } from '../payouts/host-tax-status.service';
import { EarningsAllocationService } from './earnings-allocation.service';

interface PostingRound {
	postings: EarningsPosting[];
	chargesLeft: boolean;
}

interface UnheldHosts {
	hostAddresses: Address[];
	heldOrganizationIds: string[];
}

const COLLECTION_REF_PARTS = [{ type: 'string' }, { type: 'uint256' }] as const;

class PostingNoLongerPending extends Error {}

@Injectable()
export class EarningsPostingService {
	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly chainClock: ChainClockService,
		private readonly transactions: OperatorTransactionService,
		private readonly allocations: EarningsAllocationService,
		private readonly taxStatuses: HostTaxStatusService,
		private readonly alerts: SettlementAlertService
	) {}

	async postDue(): Promise<void> {
		const manager = this.entityManager.fork();
		if (
			(await manager.count(EarningsPosting, {
				status: EarningsPostingStatus.SENT,
			})) > 0
		) {
			return;
		}
		const unsent = await manager.nativeUpdate(
			EarningsPosting,
			{ status: EarningsPostingStatus.PENDING },
			{ status: EarningsPostingStatus.FAILED }
		);
		const collected = await manager.count(CollectionRun, {
			status: CollectionRunStatus.CLAIMED,
		});
		if (
			collected === 0 &&
			unsent === 0 &&
			!(await this.locks.claim(
				EARNINGS_POSTING.CLAIM_KEY,
				EARNINGS_POSTING.INTERVAL_SECONDS
			))
		) {
			return;
		}
		const room = await this.room();
		const { postings, chargesLeft } = await this.entityManager
			.fork()
			.transactional((transaction) => this.plan(transaction, room));
		const sent = await this.send(postings);
		if (sent > 0 && (chargesLeft || sent < postings.length)) {
			await this.locks.releaseClaim(EARNINGS_POSTING.CLAIM_KEY);
		}
	}

	private async plan(
		manager: EntityManager,
		roomMicroUsd: bigint
	): Promise<PostingRound> {
		await lockEarningsPlan(manager);
		if (await anyPostingInFlight(manager)) {
			return { postings: [], chargesLeft: false };
		}
		const now = await databaseNow(manager);
		const runs = await manager.find(
			CollectionRun,
			{ status: CollectionRunStatus.CLAIMED },
			{ lockMode: LockMode.PESSIMISTIC_WRITE, orderBy: { startedAt: 'asc' } }
		);
		const escrow = configuredEscrow(this.config);
		const unheld = await this.holdHosts(
			manager,
			await postableHosts(manager, escrow, configuredPayouts(this.config))
		);
		const loaded = await postableCharges(
			manager,
			escrow,
			unheld,
			EARNINGS_POSTING.PLAN_CHARGE_LIMIT + 1
		);
		const eligible = await this.applyTaxHolds(
			manager,
			loaded.slice(0, EARNINGS_POSTING.PLAN_CHARGE_LIMIT)
		);
		const plan = planEarnings(
			eligible,
			await openHostOffsets(
				manager,
				eligible.map(({ hostOrganizationId }) => hostOrganizationId),
				now
			),
			roomMicroUsd
		);
		await this.allocations.applyOffsetOnly(manager, plan.offsetOnly, now);
		const round = randomUUID();
		const collectionRunId = runs.at(-1)?.id ?? null;
		const postings = chunkItems(plan.items, Number(MAX_POSTINGS_PER_CALL)).map(
			(items, chunkIndex) =>
				this.posting(manager, round, chunkIndex, items, collectionRunId)
		);
		for (const run of runs) run.status = CollectionRunStatus.POSTED;
		await manager.flush();
		if (roomMicroUsd === 0n && eligible.length > 0) {
			await this.alerts.raise(
				SettlementAlertKind.POSTING_LIMIT_REACHED,
				`${eligible.length} collected charges wait to be posted to hosts, but the payouts contract has no free margin or posting limit left today.`
			);
		}
		return {
			postings,
			chargesLeft: loaded.length > EARNINGS_POSTING.PLAN_CHARGE_LIMIT,
		};
	}

	private posting(
		manager: EntityManager,
		round: string,
		chunkIndex: number,
		items: PlannedPostingItem[],
		collectionRunId: string | null
	): EarningsPosting {
		return manager.create(EarningsPosting, {
			collectionRef: keccak256(
				encodeAbiParameters(COLLECTION_REF_PARTS, [round, BigInt(chunkIndex)])
			),
			collectionRunId,
			totalMicroUsd: items
				.reduce(
					(total, { amountMicroUsd }) => total + BigInt(amountMicroUsd),
					0n
				)
				.toString(),
			itemCount: items.length,
			plan: items,
			transactionId: null,
			status: EarningsPostingStatus.PENDING,
			postedAt: null,
		});
	}

	private async holdHosts(
		manager: EntityManager,
		hosts: readonly PostableHostRow[]
	): Promise<UnheldHosts> {
		const organizations = (rows: readonly PostableHostRow[]) => [
			...new Set(rows.map(({ hostOrganizationId }) => hostOrganizationId)),
		];
		const addresses = (rows: readonly PostableHostRow[]) => [
			...new Set(rows.map(({ hostAddress }) => hostAddress)),
		];
		const sanctioned = await organizationsWithOpenSanctionsCase(
			manager,
			organizations(hosts)
		);
		const pinned = hosts.filter(({ payoutPinned }) => payoutPinned);
		const cleared = pinned.filter(
			({ hostOrganizationId }) => !sanctioned.has(hostOrganizationId)
		);
		const taxHeld = await this.taxStatuses.withoutAllowance(
			manager,
			organizations(cleared)
		);
		await holdUnpinnedHostCharges(
			manager,
			addresses(hosts.filter(({ payoutPinned }) => !payoutPinned))
		);
		await holdOrganizationCharges(
			manager,
			PostingHeldReason.SANCTIONS_CASE,
			[...sanctioned],
			addresses(pinned)
		);
		await holdOrganizationCharges(
			manager,
			PostingHeldReason.TAX_FORM_REQUIRED,
			[...taxHeld],
			addresses(cleared)
		);
		return {
			hostAddresses: addresses(
				cleared.filter(
					({ hostOrganizationId }) => !taxHeld.has(hostOrganizationId)
				)
			),
			heldOrganizationIds: [...sanctioned, ...taxHeld],
		};
	}

	private async applyTaxHolds(
		manager: EntityManager,
		charges: readonly PostableChargeRow[]
	): Promise<PostableChargeRow[]> {
		const { eligible, held } = await this.taxStatuses.gate(manager, charges);
		const changed = (reason: PostingHeldReason | null) =>
			charges
				.filter(
					({ id, postingHeldReason }) =>
						(held.has(id) ? PostingHeldReason.TAX_FORM_REQUIRED : null) ===
							reason && postingHeldReason !== reason
				)
				.map(({ id }) => id);
		await storeChargeHolds(
			manager,
			PostingHeldReason.TAX_FORM_REQUIRED,
			changed(PostingHeldReason.TAX_FORM_REQUIRED)
		);
		await storeChargeHolds(manager, null, changed(null));
		return eligible;
	}

	private async room(): Promise<bigint> {
		const contract = {
			address: configuredPayouts(this.config).contractAddress,
			abi: snapflowSupplierPayoutsAbi,
		} as const;
		const [free, limit, chainNow] = await Promise.all([
			this.client.readContract({ ...contract, functionName: 'freeMargin' }),
			this.client.readContract({ ...contract, functionName: 'postingLimit' }),
			this.chainClock.now(),
		]);
		const epoch = chainSeconds(chainNow) / POSTING_LIMIT_WINDOW;
		const used = BigInt(limit.epoch) === epoch ? limit.used : 0n;
		return minBigInt(free, maxBigInt(0n, limit.daily - used));
	}

	private async send(postings: readonly EarningsPosting[]): Promise<number> {
		const payouts = configuredPayouts(this.config).contractAddress;
		for (const [sent, posting] of postings.entries()) {
			const data = encodeFunctionData({
				abi: snapflowSupplierPayoutsAbi,
				functionName: 'postEarnings',
				args: [
					posting.plan.map(({ hostAddress, amountMicroUsd }) => ({
						host: hostAddress,
						amount: BigInt(amountMicroUsd),
					})),
					posting.collectionRef,
				],
			});
			try {
				await this.transactions.send(
					SettlementTransactionKind.EARNINGS_POSTING,
					{ to: payouts, data },
					{},
					(manager, hash) => this.markSent(manager, posting.id, hash)
				);
			} catch (error) {
				if (!(error instanceof PostingNoLongerPending)) {
					await this.fail(
						postings.slice(sent).map(({ id }) => id),
						errorMessage(error)
					);
				}
				return sent;
			}
		}
		return postings.length;
	}

	private async markSent(
		manager: EntityManager,
		postingId: string,
		hash: Hex
	): Promise<void> {
		const transaction = await manager.findOneOrFail(SettlementTransaction, {
			transactionHash: hash,
		});
		const marked = await manager.nativeUpdate(
			EarningsPosting,
			{ id: postingId, status: EarningsPostingStatus.PENDING },
			{ transactionId: transaction.id, status: EarningsPostingStatus.SENT }
		);
		if (marked === 0) {
			throw new PostingNoLongerPending(
				`Earnings posting ${postingId} was failed before it was sent`
			);
		}
	}

	private async fail(
		postingIds: readonly string[],
		reason: string
	): Promise<void> {
		const [postingId] = postingIds;
		await this.entityManager
			.fork()
			.nativeUpdate(
				EarningsPosting,
				{ id: { $in: [...postingIds] }, status: EarningsPostingStatus.PENDING },
				{ status: EarningsPostingStatus.FAILED }
			);
		await this.alerts.raise(
			SettlementAlertKind.POSTING_FAILED,
			`Earnings posting ${postingId} could not be sent; the ${postingIds.length} unsent postings of its run were dropped and their charges are planned again on the next run: ${reason}`
		);
	}
}
