/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { MAX_BATCH_SIZE, snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import type { Address, ContractErrorName, PublicClient } from 'viem';
import { chunks } from '../../../common/utils/array-chunks.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addSeconds } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import {
	CLAIM_READS_PER_MULTICALL,
	COLLECTION,
} from '../../constants/collection.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { CollectionRun } from '../../entities/collection/collection-run.entity';
import { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { CollectionRunStatus } from '../../enums/collection/collection-run-status.enum';
import { UncollectedWriteOffReason } from '../../enums/collection/uncollected-write-off-reason.enum';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import {
	type CollectibleChannel,
	collectibleChannels,
} from '../../queries/collection/collectible-channels.query';
import { escrowUnfrozenClock } from '../../queries/escrow/escrow-unfrozen-time.query';
import { serviceStoppedOrganizations } from '../../queries/sanctions/service-stopping-cases.query';
import type { EscrowClaimItem } from '../../types/escrow.types';
import {
	contractRevertReason,
	isDefinitiveRevert,
} from '../../utils/chain-error.util';
import {
	type ClaimRoom,
	orderClaims,
	planClaims,
} from '../../utils/collection/collection-allocation.util';
import { chainSeconds } from '../../utils/escrow/escrow-amount.util';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { SettlementTermsService } from '../chain/settlement-terms.service';
import { ChainClockService } from '../escrow/chain-clock.service';
import { EscrowWriterService } from '../escrow/escrow-writer.service';
import { OperatorTransactionService } from '../operator/operator-transaction.service';
import { UncollectedWriteOffService } from './uncollected-write-off.service';

const SIGNER_NOT_AUTHORIZED = 'SignerNotAuthorized' satisfies ContractErrorName<
	typeof snapflowEscrowAbi
>;

@Injectable()
export class CollectionService {
	private readonly logger = new Logger(CollectionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly settlementTerms: SettlementTermsService,
		private readonly chainClock: ChainClockService,
		private readonly writer: EscrowWriterService,
		private readonly transactions: OperatorTransactionService,
		private readonly alerts: SettlementAlertService,
		private readonly writeOffs: UncollectedWriteOffService
	) {}

	async collectDue(): Promise<void> {
		const manager = this.entityManager.fork();
		if (
			(await manager.count(CollectionRun, {
				status: CollectionRunStatus.RUNNING,
			})) > 0
		) {
			return;
		}
		const escrow = configuredEscrow(this.config);
		const chainNow = await this.chainClock.now();
		const collectible = await collectibleChannels(manager, escrow);
		const { stopped, confirmed } = await serviceStoppedOrganizations(manager, [
			...new Set(collectible.map((channel) => channel.customerOrganizationId)),
		]);
		const { frozen } = await escrowUnfrozenClock(manager, escrow, chainNow);
		const chargeable: CollectibleChannel[] = [];
		for (const channel of collectible) {
			if (confirmed.has(channel.customerOrganizationId)) {
				await this.writeOffs.signed(
					channel,
					UncollectedWriteOffReason.SANCTIONS
				);
			} else if (
				!stopped.has(channel.customerOrganizationId) &&
				(channel.suspensionEndsAt === null ||
					channel.suspensionEndsAt <= chainNow)
			) {
				chargeable.push(channel);
			}
		}
		if (
			await this.locks.claim(
				COLLECTION.UNSIGNED_WRITE_OFF_KEY,
				COLLECTION.INTERVAL_SECONDS
			)
		) {
			await this.writeOffs.unsignedDue(chainNow, frozen);
		}
		if (frozen) return;
		const failed = new Set(
			chargeable
				.filter(
					(channel) =>
						channel.claimError !== null && this.deadline(channel) <= chainNow
				)
				.map(({ paymentChannelId }) => paymentChannelId)
		);
		const working = await this.writeOffUnclaimable(
			chargeable.filter(
				({ paymentChannelId }) => !failed.has(paymentChannelId)
			),
			chainNow
		);
		const urgentBefore = addSeconds(chainNow, COLLECTION.DEADLINE_SECONDS);
		const urgent = working.filter(
			(channel) =>
				channel.claimError === null && this.deadline(channel) <= urgentBefore
		);
		const hourly = await this.locks.claim(
			COLLECTION.CLAIM_KEY,
			COLLECTION.INTERVAL_SECONDS
		);
		if (urgent.length === 0 && !hourly) return;
		let left: boolean;
		try {
			const retried = hourly
				? await this.writeOffUnclaimable(
						chargeable.filter(({ paymentChannelId }) =>
							failed.has(paymentChannelId)
						),
						chainNow
					)
				: [];
			left = await this.claimNext(
				orderClaims([...working, ...retried], {
					urgentBefore,
					minimumMicroUsd: COLLECTION.MINIMUM_MICRO_USD,
					deadline: (channel) => this.deadline(channel),
				}),
				urgent.length > 0
			);
		} catch (error) {
			await this.locks.releaseClaim(COLLECTION.CLAIM_KEY);
			await this.alerts.raise(
				SettlementAlertKind.COLLECTION_FAILED,
				`Collecting payment channels failed before the claim was sent: ${errorMessage(error)}. It is tried again on the next run.`
			);
			throw error;
		}
		if (left) await this.locks.releaseClaim(COLLECTION.CLAIM_KEY);
	}

	private async writeOffUnclaimable(
		channels: readonly CollectibleChannel[],
		chainNow: Date
	): Promise<CollectibleChannel[]> {
		const unclaimable = await this.unclaimable(
			channels.filter((channel) => this.deadline(channel) <= chainNow),
			chainNow
		);
		const open: CollectibleChannel[] = [];
		for (const channel of channels) {
			if (unclaimable.has(channel.paymentChannelId)) {
				await this.writeOffs.signed(
					channel,
					UncollectedWriteOffReason.CLAIM_DEADLINE
				);
			} else {
				open.push(channel);
			}
		}
		return open;
	}

	private deadline({ timestamp }: Pick<CollectibleChannel, 'timestamp'>): Date {
		return addSeconds(
			timestamp,
			this.settlementTerms.windows.claimWindowSeconds
		);
	}

	private get escrow() {
		return {
			address: configuredEscrow(this.config).contractAddress,
			abi: snapflowEscrowAbi,
		} as const;
	}

	private get deployless(): boolean {
		return this.client.chain?.contracts?.multicall3 === undefined;
	}

	private async unclaimable(
		overdue: readonly CollectibleChannel[],
		chainNow: Date
	): Promise<Set<string>> {
		const nowSeconds = chainSeconds(chainNow);
		const unclaimable = new Set<string>();
		for (const batch of chunks(overdue, CLAIM_READS_PER_MULTICALL)) {
			const deadlines = await this.client.multicall({
				allowFailure: true,
				deployless: this.deployless,
				contracts: batch.map(
					({ customerAddress, signerAddress }) =>
						({
							...this.escrow,
							functionName: 'claimDeadlineOf',
							args: [customerAddress, signerAddress],
						}) as const
				),
			});
			batch.forEach((channel, index) => {
				const deadline = deadlines[index];
				if (deadline.status === 'failure') {
					if (
						!isDefinitiveRevert(deadline.error) ||
						contractRevertReason(deadline.error) !== SIGNER_NOT_AUTHORIZED
					) {
						throw deadline.error;
					}
					unclaimable.add(channel.paymentChannelId);
				} else if (deadline.result <= nowSeconds) {
					unclaimable.add(channel.paymentChannelId);
				}
			});
		}
		return unclaimable;
	}

	private async claimNext(
		candidates: readonly CollectibleChannel[],
		urgent: boolean
	): Promise<boolean> {
		if (candidates.length === 0) return false;
		const planned = planClaims(candidates, await this.claimRoom(candidates));
		if (planned.length === 0) {
			if (urgent) {
				await this.alerts.raise(
					SettlementAlertKind.COLLECTION_DEADLINE_MISSED,
					`${candidates.length} payment channels reach their claim deadline within ${COLLECTION.DEADLINE_SECONDS} seconds but the escrow claim limits leave no room to claim them.`
				);
			}
			return false;
		}
		const byId = new Map(
			candidates.map((channel) => [channel.paymentChannelId, channel])
		);
		const channelOf = (paymentChannelId: string): CollectibleChannel => {
			const channel = byId.get(paymentChannelId);
			if (!channel) {
				throw new Error(`Planned claim ${paymentChannelId} is not collectible`);
			}
			return channel;
		};
		const plan = planned.slice(0, MAX_BATCH_SIZE);
		const items: EscrowClaimItem[] = plan.map(
			({ paymentChannelId, amountMicroUsd }) => {
				const channel = channelOf(paymentChannelId);
				return {
					voucher: {
						customer: channel.customerAddress,
						salt: channel.salt,
						cumulativeAmount: channel.cumulativeMicroUsd,
						timestamp: chainSeconds(channel.timestamp),
						metadata: channel.metadata,
					},
					signature: channel.signature,
					signer: channel.signerAddress,
					maxAmount: amountMicroUsd,
				};
			}
		);
		const { call } = await this.writer.claimBatch(items);
		await this.transactions.send(
			SettlementTransactionKind.COLLECTION_CLAIM,
			call,
			{},
			async (manager, hash) => {
				const transaction = await manager.findOneOrFail(SettlementTransaction, {
					transactionHash: hash,
				});
				manager.create(CollectionRun, {
					status: CollectionRunStatus.RUNNING,
					claimedMicroUsd: '0',
					channelCount: plan.length,
					finishedAt: null,
					transactionIds: [transaction.id],
				});
				await manager.flush();
			}
		);
		return planned
			.slice(MAX_BATCH_SIZE)
			.some(
				({ paymentChannelId }) =>
					channelOf(paymentChannelId).claimError === null
			);
	}

	private async claimRoom(
		candidates: readonly CollectibleChannel[]
	): Promise<ClaimRoom> {
		const customers = [
			...new Set(candidates.map(({ customerAddress }) => customerAddress)),
		];
		const customerMicroUsd = new Map<Address, bigint>();
		let globalMicroUsd: bigint | null = null;
		for (const batch of chunks(customers, CLAIM_READS_PER_MULTICALL)) {
			const rooms = await this.client.multicall({
				allowFailure: false,
				deployless: this.deployless,
				contracts: batch.map(
					(customer) =>
						({
							...this.escrow,
							functionName: 'claimRoomOf',
							args: [customer],
						}) as const
				),
			});
			for (const [index, customer] of batch.entries()) {
				const [globalRoom, customerRoom] = rooms[index];
				if (globalMicroUsd === null || globalRoom < globalMicroUsd) {
					globalMicroUsd = globalRoom;
				}
				customerMicroUsd.set(customer, customerRoom);
			}
		}
		return { globalMicroUsd: globalMicroUsd ?? 0n, customerMicroUsd };
	}
}
